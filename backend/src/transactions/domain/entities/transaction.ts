import { err, ok, type Result } from '../../../shared/domain/result';
import { Quantity } from '../../../shared/domain/value-objects/quantity';
import type {
  InvalidTransaction,
  TransactionAlreadyFinalized,
} from '../errors/transaction-errors';
import type { ShippingAddress } from '../value-objects/shipping-address';
import {
  isFinalStatus,
  type TransactionStatus,
} from '../value-objects/transaction-status';

export type TransactionProps = {
  id: string;
  reference: string;
  idempotencyKey: string;
  requestFingerprint: string;
  customerId: string;
  productId: string;
  quantity: number;
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
  shippingAddress: ShippingAddress;
  status: TransactionStatus;
  statusMessage: string | null;
  externalPaymentId: string | null;
  paymentAttemptedAt: Date | null;
  expiresAt: Date;
  finalizedAt: Date | null;
  stockReleasedAt: Date | null;
  createdAt: Date;
  deliveryId: string | null;
};

export type NewTransactionProps = Omit<
  TransactionProps,
  | 'status'
  | 'statusMessage'
  | 'externalPaymentId'
  | 'paymentAttemptedAt'
  | 'finalizedAt'
  | 'stockReleasedAt'
  | 'deliveryId'
>;

/** A purchase attempt. It is created PENDING and moves once to a final status. Changes return a new instance. */
export class Transaction {
  private constructor(private readonly props: TransactionProps) {}

  static createPending(
    props: NewTransactionProps,
  ): Result<Transaction, InvalidTransaction> {
    const invalid = (reason: string) =>
      err<InvalidTransaction>({ code: 'INVALID_TRANSACTION', reason });
    if (!Quantity.create(props.quantity).ok)
      return invalid('The quantity is invalid.');
    if (
      props.productAmountInCents !==
      props.unitPriceInCents * props.quantity
    ) {
      return invalid(
        'The product amount is not the unit price times the quantity.',
      );
    }
    if (
      props.totalInCents !==
      props.productAmountInCents +
        props.baseFeeInCents +
        props.deliveryFeeInCents
    ) {
      return invalid('The total is not the product amount plus the fees.');
    }
    return ok(
      new Transaction({
        ...props,
        status: 'PENDING',
        statusMessage: null,
        externalPaymentId: null,
        paymentAttemptedAt: null,
        finalizedAt: null,
        stockReleasedAt: null,
        deliveryId: null,
      }),
    );
  }

  /** Rebuilds a stored transaction. Only the persistence mapper uses it. */
  static restore(props: TransactionProps): Transaction {
    return new Transaction(props);
  }

  get id(): string {
    return this.props.id;
  }
  get reference(): string {
    return this.props.reference;
  }
  get status(): TransactionStatus {
    return this.props.status;
  }
  get externalPaymentId(): string | null {
    return this.props.externalPaymentId;
  }
  get requestFingerprint(): string {
    return this.props.requestFingerprint;
  }

  isFinal(): boolean {
    return isFinalStatus(this.props.status);
  }

  toProps(): TransactionProps {
    return { ...this.props };
  }

  /** Recorded before the gateway is called: from then on the gateway may have the payment. */
  markPaymentAttempted(
    now: Date,
  ): Result<Transaction, TransactionAlreadyFinalized> {
    return this.change({ paymentAttemptedAt: now });
  }

  recordPaymentAccepted(
    externalPaymentId: string,
  ): Result<Transaction, TransactionAlreadyFinalized> {
    if (this.props.externalPaymentId !== null) return this.alreadyFinalized();
    return this.change({ externalPaymentId });
  }

  recordPaymentRejected(
    message: string,
    now: Date,
  ): Result<Transaction, TransactionAlreadyFinalized> {
    return this.change({
      status: 'ERROR',
      statusMessage: message,
      finalizedAt: now,
    });
  }

  /** Applies the gateway's status. PENDING keeps the transaction as it is; a final status is applied once. */
  finalize(
    status: TransactionStatus,
    statusMessage: string | null,
    now: Date,
  ): Result<Transaction, TransactionAlreadyFinalized> {
    if (this.isFinal()) return this.alreadyFinalized();
    if (status === 'PENDING') return ok(this);
    return this.change({ status, statusMessage, finalizedAt: now });
  }

  private change(
    changes: Partial<TransactionProps>,
  ): Result<Transaction, TransactionAlreadyFinalized> {
    if (this.isFinal()) return this.alreadyFinalized();
    return ok(new Transaction({ ...this.props, ...changes }));
  }

  private alreadyFinalized() {
    return err<TransactionAlreadyFinalized>({
      code: 'TRANSACTION_ALREADY_FINALIZED',
      transactionId: this.props.id,
    });
  }
}
