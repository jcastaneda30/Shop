import type { PaymentGateway } from '../../../checkout/domain/ports/payment-gateway';
import type { Customer } from '../../../customers/domain/entities/customer';
import type { CustomerNotFound } from '../../../customers/domain/errors/customer-errors';
import type { CustomerRepository } from '../../../customers/domain/ports/customer-repository';
import type { Product } from '../../../products/domain/entities/product';
import type {
  InsufficientStock,
  ProductNotFound,
} from '../../../products/domain/errors/product-errors';
import type { FeePolicy } from '../../../products/domain/ports/fee-policy';
import type { ProductRepository } from '../../../products/domain/ports/product-repository';
import { calculatePurchase } from '../../../products/domain/services/pricing';
import type { Clock } from '../../../shared/domain/ports/clock';
import type { IdGenerator } from '../../../shared/domain/ports/id-generator';
import {
  andThen,
  andThenAsync,
  err,
  ok,
  type Result,
} from '../../../shared/domain/result';
import {
  Money,
  type InvalidMoney,
} from '../../../shared/domain/value-objects/money';
import {
  Quantity,
  type InvalidQuantity,
} from '../../../shared/domain/value-objects/quantity';
import { Transaction } from '../../domain/entities/transaction';
import type {
  IdempotencyKeyReused,
  InvalidShippingAddress,
  InvalidTransaction,
  TransactionAlreadyFinalized,
} from '../../domain/errors/transaction-errors';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import { requestFingerprint } from '../../domain/services/request-fingerprint';
import {
  ShippingAddress,
  type ShippingAddressProps,
} from '../../domain/value-objects/shipping-address';
import { TransactionReference } from '../../domain/value-objects/transaction-reference';
import { toTransactionView, type TransactionView } from '../transaction-view';

export type CreateAndPayTransactionInput = {
  idempotencyKey: string;
  productId: string;
  quantity: number;
  customerId: string;
  shippingAddress: Omit<ShippingAddressProps, 'addressLine2' | 'postalCode'> & {
    addressLine2?: string;
    postalCode?: string;
  };
  payment: {
    cardToken: string;
    installments: number;
    acceptanceToken: string;
    personalDataAuthToken: string;
  };
};

export type CreateAndPayTransactionOutput = {
  transaction: TransactionView;
  replayed: boolean;
};

export type CreateAndPayTransactionError =
  | IdempotencyKeyReused
  | InvalidQuantity
  | ProductNotFound
  | CustomerNotFound
  | InvalidShippingAddress
  | InsufficientStock
  | InvalidMoney
  | InvalidTransaction
  | TransactionAlreadyFinalized;

export type CreateAndPayTransactionDependencies = {
  transactions: TransactionRepository;
  products: ProductRepository;
  customers: CustomerRepository;
  gateway: PaymentGateway;
  fees: FeePolicy;
  clock: Clock;
  ids: IdGenerator;
  transactionTtlMinutes: number;
};

type ValidPurchase = {
  product: Product;
  customer: Customer;
  quantity: Quantity;
  shippingAddress: ShippingAddress;
};

type ValidationError =
  InvalidQuantity | ProductNotFound | CustomerNotFound | InvalidShippingAddress;

type Outcome = Result<
  CreateAndPayTransactionOutput,
  CreateAndPayTransactionError
>;

/**
 * UC-07 Create and pay transaction. The order of operations matters:
 * replay check, validation, pricing, atomic stock reservation and insert,
 * payment attempt mark, gateway call outside any database transaction, outcome.
 */
export class CreateAndPayTransactionUseCase {
  constructor(private readonly deps: CreateAndPayTransactionDependencies) {}

  async execute(input: CreateAndPayTransactionInput): Promise<Outcome> {
    const fingerprint = requestFingerprint({
      productId: input.productId,
      quantity: input.quantity,
      customerId: input.customerId,
      installments: input.payment.installments,
      shippingAddress: input.shippingAddress,
    });
    const replay = await this.findReplay(input.idempotencyKey, fingerprint);
    if (replay) return replay;
    return andThenAsync(await this.validate(input), (purchase) =>
      andThenAsync(this.buildPending(purchase, input, fingerprint), (pending) =>
        this.reserveAndPay(pending, purchase.customer, input, fingerprint),
      ),
    );
  }

  /** 1. A stored transaction with the same key is a replay, or a reused key if the purchase differs. */
  private async findReplay(
    idempotencyKey: string,
    fingerprint: string,
  ): Promise<Outcome | null> {
    const stored =
      await this.deps.transactions.findByIdempotencyKey(idempotencyKey);
    if (!stored) return null;
    if (stored.requestFingerprint !== fingerprint)
      return err({ code: 'IDEMPOTENCY_KEY_REUSED', transactionId: stored.id });
    return ok({ transaction: toTransactionView(stored), replayed: true });
  }

  /** 2. Quantity, product, customer and address. */
  private async validate(
    input: CreateAndPayTransactionInput,
  ): Promise<Result<ValidPurchase, ValidationError>> {
    return andThenAsync(
      Quantity.create(input.quantity),
      async (quantity): Promise<Result<ValidPurchase, ValidationError>> => {
        const product = await this.deps.products.findById(input.productId);
        if (!product)
          return err({
            code: 'PRODUCT_NOT_FOUND' as const,
            productId: input.productId,
          });
        const customer = await this.deps.customers.findById(input.customerId);
        if (!customer)
          return err({
            code: 'CUSTOMER_NOT_FOUND' as const,
            customerId: input.customerId,
          });
        const shippingAddress = ShippingAddress.create(input.shippingAddress);
        return shippingAddress.ok
          ? ok({
              product,
              customer,
              quantity,
              shippingAddress: shippingAddress.value,
            })
          : shippingAddress;
      },
    );
  }

  /** 3. Price with calculatePurchase, the same function as the quote, and build the PENDING transaction. */
  private buildPending(
    purchase: ValidPurchase,
    input: CreateAndPayTransactionInput,
    fingerprint: string,
  ): Result<Transaction, InvalidMoney | InvalidTransaction> {
    return andThen(
      Money.fromCents(purchase.product.priceInCents),
      (unitPrice) => {
        const now = this.deps.clock.now();
        return Transaction.createPending({
          id: this.deps.ids.uuid(),
          reference: TransactionReference.generate(
            this.deps.ids,
            this.deps.clock,
          ),
          idempotencyKey: input.idempotencyKey,
          requestFingerprint: fingerprint,
          customerId: purchase.customer.id,
          productId: purchase.product.id,
          quantity: purchase.quantity.units,
          ...calculatePurchase(unitPrice, purchase.quantity, this.deps.fees),
          currency: 'COP',
          shippingAddress: purchase.shippingAddress,
          expiresAt: new Date(
            now.getTime() + this.deps.transactionTtlMinutes * 60_000,
          ),
          createdAt: now,
        });
      },
    );
  }

  /** 4–8. Reserve and insert atomically, mark the attempt, call the gateway, record the outcome. */
  private async reserveAndPay(
    pending: Transaction,
    customer: Customer,
    input: CreateAndPayTransactionInput,
    fingerprint: string,
  ): Promise<Outcome> {
    const created = await this.deps.transactions.reserveStockAndCreate(pending);
    if (!created.ok) {
      if (created.error.code === 'INSUFFICIENT_STOCK')
        return err(created.error);
      // A concurrent request with the same key won the insert: answer with its transaction.
      const replay = await this.findReplay(input.idempotencyKey, fingerprint);
      // The insert only conflicts with a committed row, so the lookup cannot miss.
      if (!replay)
        throw new Error(
          'Idempotency key conflict without a stored transaction',
        );
      return replay;
    }
    return andThenAsync(
      created.value.markPaymentAttempted(this.deps.clock.now()),
      async (attempted) => {
        await this.deps.transactions.save(attempted, 'PENDING');
        const recorded = await this.pay(attempted, customer, input);
        return andThenAsync(recorded, async (transaction) => {
          await this.deps.transactions.save(transaction, 'PENDING');
          return ok({
            transaction: toTransactionView(transaction),
            replayed: false,
          });
        });
      },
    );
  }

  private async pay(
    transaction: Transaction,
    customer: Customer,
    input: CreateAndPayTransactionInput,
  ): Promise<Result<Transaction, TransactionAlreadyFinalized>> {
    const props = transaction.toProps();
    const payment = await this.deps.gateway.createPayment({
      reference: props.reference,
      amountInCents: props.totalInCents,
      currency: props.currency,
      customerEmail: customer.email.value,
      ...input.payment,
    });
    if (payment.ok)
      return transaction.recordPaymentAccepted(payment.value.externalPaymentId);
    if (payment.error.code === 'PAYMENT_REJECTED') {
      return transaction.recordPaymentRejected(
        payment.error.reason,
        this.deps.clock.now(),
      );
    }
    // Unavailable: the gateway may or may not have the payment. Sync-on-read and the release job resolve it.
    return ok(transaction);
  }
}
