// Fixtures server for manual checks without the backend. Not part of the app bundle or of coverage.
//
//   npm run dev:fixtures
//   VITE_API_URL=http://localhost:3001 VITE_PAYMENT_GATEWAY_URL=http://localhost:3001/gateway npm run dev
//
// It answers every endpoint of docs/plans/api-contract.md from the contract fixtures, with
// scripted behavior:
//   - the catalog has 20 products (two pages), one without stock and one without images;
//   - a quantity above 5 (or above the stock) returns 409 INSUFFICIENT_STOCK;
//   - POST /transactions returns PENDING; GET /transactions/:id returns the final status
//     after 3 calls: APPROVED, or DECLINED for a card ending in 1111;
//   - /gateway/* imitates the payment gateway's tokenization, so the card form works too.
//
// Node strips the types of the fixtures file, so the fixtures are not duplicated here.
import { createServer } from 'node:http';
import { constants, createDecipheriv, generateKeyPairSync, privateDecrypt, randomUUID } from 'node:crypto';
import {
  checkoutConfigFixture,
  productFixture,
  productIdFixture,
} from '../src/services/fixtures/index.ts';

const PORT = Number(process.env.FIXTURES_PORT ?? 3001);
const PAGE_SIZE = 15;
const MAX_QUANTITY = 5;
const POLLS_BEFORE_FINAL = 3;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------- catalog

const PRODUCT_NAMES = [
  'Wireless Headphones',
  'Mechanical Keyboard',
  'Ergonomic Mouse',
  'USB-C Hub',
  'Portable Speaker',
  'Smart Watch',
  'Fitness Band',
  'Action Camera',
  'Vintage Camera',
  'Desk Lamp',
  'Laptop Stand',
  'Webcam HD',
  'Noise Cancelling Earbuds',
  'Gaming Controller',
  'External SSD',
  'Power Bank',
  'Phone Tripod',
  'Microphone Kit',
  'E-Reader',
  'Drawing Tablet',
];

const COLORS = ['#2563eb', '#16a34a', '#db2777', '#ea580c', '#7c3aed', '#0891b2'];

function fakeUuid(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function imageUrl(productIndex, position) {
  return `http://localhost:${PORT}/images/${productIndex}/${position}.svg`;
}

const catalog = PRODUCT_NAMES.map((name, index) => {
  const id = index === 0 ? productIdFixture : fakeUuid(index);
  const imageCount = name === 'Desk Lamp' ? 0 : index === 0 ? 6 : 1 + (index % 4);
  return {
    id,
    name,
    description:
      index === 0
        ? productFixture.description
        : `${name} for everyday use. A dummy product served by the fixtures server.`,
    priceInCents: index === 0 ? productFixture.priceInCents : (50 + index * 37) * 100000,
    stock: name === 'Vintage Camera' ? 0 : index === 0 ? productFixture.stock : 3 + ((index * 7) % 20),
    currency: 'COP',
    images: Array.from({ length: imageCount }, (_, position) => ({
      url: imageUrl(index, position),
      altText: `${name}, view ${position + 1}`,
      width: 800,
      height: 800,
      position,
    })),
  };
});

function productSummary(product) {
  return {
    id: product.id,
    name: product.name,
    priceInCents: product.priceInCents,
    stock: product.stock,
    mainImage: product.images[0] ?? null,
  };
}

function imageSvg(productIndex, position) {
  const color = COLORS[(productIndex + position) % COLORS.length];
  const name = PRODUCT_NAMES[productIndex] ?? 'Product';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <rect width="800" height="800" fill="${color}"/>
  <text x="400" y="380" font-family="sans-serif" font-size="48" fill="#fff" text-anchor="middle">${name}</text>
  <text x="400" y="460" font-family="sans-serif" font-size="36" fill="#fff" text-anchor="middle">Image ${position + 1}</text>
</svg>`;
}

// ---------------------------------------------------------------- state

const customers = new Map();
const transactions = new Map();
const transactionsByIdempotencyKey = new Map();
const deliveries = new Map();
const cardTokens = new Map();
let referenceCounter = 0;

// ---------------------------------------------------------------- payment gateway imitation

// Manual sandbox check: FIXTURES_GATEWAY_PUBLIC_KEY and FIXTURES_GATEWAY_URL together make the config
// serve the real gateway's public key and tokenization key (fetched once here, like the backend does).
// Otherwise the config serves the imitation's own key, so the default flow works offline.
let configPublicKey = checkoutConfigFixture.publicKey;
let configTokenizationKey;
const gatewayPublicKey = process.env.FIXTURES_GATEWAY_PUBLIC_KEY;
const gatewayUrl = process.env.FIXTURES_GATEWAY_URL;
if (gatewayPublicKey && gatewayUrl) {
  const keyResponse = await fetch(`${gatewayUrl.replace(/\/+$/, '')}/tokens/keys/tokenization`, {
    headers: { Authorization: `Bearer ${gatewayPublicKey}` },
  });
  if (!keyResponse.ok) throw new Error(`The gateway did not return the tokenization key (HTTP ${keyResponse.status}).`);
  configPublicKey = gatewayPublicKey;
  configTokenizationKey = (await keyResponse.json()).data.publicKey;
}

const { publicKey: tokenizationPublicKey, privateKey: tokenizationPrivateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
configTokenizationKey ??= tokenizationPublicKey;


function base64UrlDecode(value) {
  return Buffer.from(value, 'base64url');
}

// Compact JWE with RSA-OAEP-256 and A256GCM, the format the frontend builds.
function decryptCompactJwe(jwe) {
  const [protectedHeader, encryptedKey, iv, ciphertext, tag] = jwe.split('.');
  const contentKey = privateDecrypt(
    { key: tokenizationPrivateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    base64UrlDecode(encryptedKey),
  );
  const decipher = createDecipheriv('aes-256-gcm', contentKey, base64UrlDecode(iv));
  decipher.setAAD(Buffer.from(protectedHeader, 'ascii'));
  decipher.setAuthTag(base64UrlDecode(tag));
  const plaintext = Buffer.concat([decipher.update(base64UrlDecode(ciphertext)), decipher.final()]);
  return JSON.parse(plaintext.toString('utf8'));
}

function cardBrand(number) {
  if (/^4/.test(number)) return 'VISA';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(number)) return 'MASTERCARD';
  return 'UNKNOWN';
}

function isPublicKeyAuthorized(request) {
  return /^Bearer pub_/.test(request.headers.authorization ?? '');
}

// ---------------------------------------------------------------- http helpers

function send(response, status, body, contentType = 'application/json') {
  response.writeHead(status, { 'Content-Type': contentType });
  response.end(contentType === 'application/json' ? JSON.stringify(body) : body);
}

function sendError(response, status, code, message, details) {
  send(response, status, { statusCode: status, code, message, ...(details ? { details } : {}) });
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (chunks.length === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return undefined;
  }
}

function maskEmail(email) {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 1)}***@${domain}`;
}

function maskPhone(phone) {
  return `${'*'.repeat(Math.max(phone.length - 4, 0))}${phone.slice(-4)}`;
}

function findProduct(response, productId) {
  if (!UUID_PATTERN.test(productId)) {
    sendError(response, 400, 'VALIDATION_ERROR', 'The product id must be a UUID.', { fields: ['id'] });
    return undefined;
  }
  const product = catalog.find((candidate) => candidate.id === productId);
  if (!product) {
    sendError(response, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    return undefined;
  }
  return product;
}

function availableUnits(product) {
  return Math.min(product.stock, MAX_QUANTITY);
}

function amountsFor(product, quantity) {
  const productAmountInCents = product.priceInCents * quantity;
  const { baseFeeInCents, deliveryFeeInCents } = checkoutConfigFixture;
  return {
    unitPriceInCents: product.priceInCents,
    productAmountInCents,
    baseFeeInCents,
    deliveryFeeInCents,
    totalInCents: productAmountInCents + baseFeeInCents + deliveryFeeInCents,
    currency: 'COP',
  };
}

function finalize(transaction, status) {
  transaction.status = status;
  transaction.finalizedAt = new Date().toISOString();
  const product = catalog.find((candidate) => candidate.id === transaction.productId);
  if (status === 'APPROVED') {
    const delivery = {
      id: randomUUID(),
      transactionId: transaction.id,
      status: 'PENDING',
      recipientName: transaction.shippingAddress.recipientName,
      recipientPhone: maskPhone(transaction.shippingAddress.recipientPhone),
      addressLine1: transaction.shippingAddress.addressLine1,
      addressLine2: transaction.shippingAddress.addressLine2 ?? null,
      city: transaction.shippingAddress.city,
      region: transaction.shippingAddress.region,
      postalCode: transaction.shippingAddress.postalCode ?? null,
      country: transaction.shippingAddress.country,
      createdAt: transaction.finalizedAt,
      shippedAt: null,
      deliveredAt: null,
    };
    deliveries.set(delivery.id, delivery);
    transaction.deliveryId = delivery.id;
  } else {
    transaction.statusMessage = 'The card was declined.';
    // The backend's stock release job returns the reserved units of a failed transaction.
    if (product) product.stock += transaction.quantity;
  }
}

function publicTransaction(transaction) {
  const { shippingAddress: _shippingAddress, polls: _polls, outcome: _outcome, ...rest } = transaction;
  return rest;
}

// ---------------------------------------------------------------- routes

async function handle(request, response) {
  const url = new URL(request.url ?? '/', `http://localhost:${PORT}`);
  const segments = url.pathname.split('/').filter(Boolean);
  const method = request.method ?? 'GET';

  // GET /images/:productIndex/:position.svg
  if (method === 'GET' && segments[0] === 'images' && segments.length === 3) {
    return send(response, 200, imageSvg(Number(segments[1]), Number.parseInt(segments[2], 10)), 'image/svg+xml');
  }

  if (method === 'GET' && url.pathname === '/health') {
    return send(response, 200, { status: 'ok' });
  }

  // GET /products
  if (method === 'GET' && url.pathname === '/products') {
    const page = Number(url.searchParams.get('page') ?? '1');
    if (!Number.isInteger(page) || page < 1) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'page must be a positive integer.', { fields: ['page'] });
    }
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const matches = catalog
      .filter((product) => product.name.toLowerCase().includes(search))
      .sort((left, right) => left.name.localeCompare(right.name));
    const start = (page - 1) * PAGE_SIZE;
    return send(response, 200, {
      items: matches.slice(start, start + PAGE_SIZE).map(productSummary),
      page,
      pageSize: PAGE_SIZE,
      totalItems: matches.length,
      totalPages: Math.max(1, Math.ceil(matches.length / PAGE_SIZE)),
    });
  }

  // GET /products/:id and GET /products/:id/quote
  if (method === 'GET' && segments[0] === 'products' && segments.length >= 2) {
    const product = findProduct(response, segments[1]);
    if (!product) return undefined;
    if (segments.length === 2) {
      return send(response, 200, product);
    }
    if (segments[2] === 'quote') {
      const quantity = Number(url.searchParams.get('quantity'));
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return sendError(response, 400, 'VALIDATION_ERROR', 'quantity must be between 1 and 10.', {
          fields: ['quantity'],
        });
      }
      if (quantity > availableUnits(product)) {
        return sendError(response, 409, 'INSUFFICIENT_STOCK', `Only ${availableUnits(product)} units are available.`, {
          availableStock: availableUnits(product),
        });
      }
      return send(response, 200, {
        productId: product.id,
        quantity,
        availableStock: product.stock,
        ...amountsFor(product, quantity),
      });
    }
  }

  // GET /checkout/config
  if (method === 'GET' && url.pathname === '/checkout/config') {
    return send(response, 200, { ...checkoutConfigFixture, publicKey: configPublicKey, tokenizationKey: configTokenizationKey });
  }

  // POST /customers
  if (method === 'POST' && url.pathname === '/customers') {
    const body = await readBody(request);
    if (!body || typeof body.fullName !== 'string' || typeof body.email !== 'string' || typeof body.phone !== 'string') {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Invalid customer.', { fields: ['fullName', 'email', 'phone'] });
    }
    const email = body.email.trim().toLowerCase();
    const existing = [...customers.values()].find((customer) => customer.email === email);
    const customer = { id: existing?.id ?? randomUUID(), fullName: body.fullName.trim(), email, phone: body.phone };
    customers.set(customer.id, customer);
    return send(response, existing ? 200 : 201, {
      id: customer.id,
      fullName: customer.fullName,
      email: maskEmail(customer.email),
      phone: maskPhone(customer.phone),
    });
  }

  // GET /customers/:id
  if (method === 'GET' && segments[0] === 'customers' && segments.length === 2) {
    const customer = customers.get(segments[1]);
    if (!customer) return sendError(response, 404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    return send(response, 200, { ...customer, email: maskEmail(customer.email), phone: maskPhone(customer.phone) });
  }

  // POST /transactions
  if (method === 'POST' && url.pathname === '/transactions') {
    const idempotencyKey = request.headers['idempotency-key'];
    if (typeof idempotencyKey !== 'string' || !UUID_PATTERN.test(idempotencyKey)) {
      return sendError(response, 400, 'IDEMPOTENCY_KEY_REQUIRED', 'A UUID v4 Idempotency-Key header is required.');
    }
    const replayed = transactionsByIdempotencyKey.get(idempotencyKey);
    if (replayed) {
      return send(response, 200, publicTransaction(replayed));
    }
    const body = await readBody(request);
    if (!body || typeof body.productId !== 'string' || !body.shippingAddress || !body.payment) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Invalid transaction.');
    }
    const product = findProduct(response, body.productId);
    if (!product) return undefined;
    if (!customers.has(body.customerId)) {
      return sendError(response, 404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    }
    if (body.quantity > availableUnits(product)) {
      return sendError(response, 409, 'INSUFFICIENT_STOCK', `Only ${availableUnits(product)} units are available.`, {
        availableStock: availableUnits(product),
      });
    }
    product.stock -= body.quantity;
    referenceCounter += 1;
    const card = cardTokens.get(body.payment.cardToken);
    const transaction = {
      id: randomUUID(),
      reference: `SHOP-FIXTURE-${String(referenceCounter).padStart(4, '0')}`,
      status: 'PENDING',
      statusMessage: null,
      productId: product.id,
      customerId: body.customerId,
      quantity: body.quantity,
      ...amountsFor(product, body.quantity),
      deliveryId: null,
      createdAt: new Date().toISOString(),
      finalizedAt: null,
      shippingAddress: body.shippingAddress,
      polls: 0,
      outcome: card?.lastFour === '1111' ? 'DECLINED' : 'APPROVED',
    };
    transactions.set(transaction.id, transaction);
    transactionsByIdempotencyKey.set(idempotencyKey, transaction);
    return send(response, 201, publicTransaction(transaction));
  }

  // GET /transactions/:id and GET /transactions/:id/delivery
  if (method === 'GET' && segments[0] === 'transactions' && segments.length >= 2) {
    const transaction = transactions.get(segments[1]);
    if (!transaction) return sendError(response, 404, 'TRANSACTION_NOT_FOUND', 'Transaction not found.');
    if (segments[2] === 'delivery') {
      const delivery = transaction.deliveryId ? deliveries.get(transaction.deliveryId) : undefined;
      if (!delivery) return sendError(response, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');
      return send(response, 200, delivery);
    }
    if (transaction.status === 'PENDING') {
      transaction.polls += 1;
      if (transaction.polls >= POLLS_BEFORE_FINAL) finalize(transaction, transaction.outcome);
    }
    return send(response, 200, publicTransaction(transaction));
  }

  // GET /deliveries/:id
  if (method === 'GET' && segments[0] === 'deliveries' && segments.length === 2) {
    const delivery = deliveries.get(segments[1]);
    if (!delivery) return sendError(response, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');
    return send(response, 200, delivery);
  }

  // Payment gateway imitation: GET /gateway/tokens/keys/tokenization
  if (method === 'GET' && url.pathname === '/gateway/tokens/keys/tokenization') {
    if (!isPublicKeyAuthorized(request)) return send(response, 401, { error: { type: 'INVALID_ACCESS_TOKEN' } });
    return send(response, 200, { data: { publicKey: tokenizationPublicKey } });
  }

  // Payment gateway imitation: POST /gateway/tokens/cards
  if (method === 'POST' && url.pathname === '/gateway/tokens/cards') {
    if (!isPublicKeyAuthorized(request)) return send(response, 401, { error: { type: 'INVALID_ACCESS_TOKEN' } });
    const body = await readBody(request);
    let card;
    try {
      card = typeof body?.payload === 'string' ? decryptCompactJwe(body.payload) : body;
    } catch {
      return send(response, 422, { error: { type: 'INPUT_VALIDATION_ERROR', reason: 'payload' } });
    }
    const number = String(card?.number ?? '');
    if (number.length < 13 || cardBrand(number) === 'UNKNOWN') {
      return send(response, 422, { error: { type: 'INPUT_VALIDATION_ERROR', reason: 'number' } });
    }
    const token = `tok_fixture_${randomUUID().replaceAll('-', '')}`;
    const lastFour = number.slice(-4);
    cardTokens.set(token, { lastFour });
    return send(response, 201, {
      status: 'CREATED',
      data: { id: token, brand: cardBrand(number), last_four: lastFour },
    });
  }

  return sendError(response, 404, 'NOT_FOUND', `No fixture for ${method} ${url.pathname}.`);
}

const server = createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key, Authorization, Accept');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }
  handle(request, response).catch(() => {
    sendError(response, 500, 'INTERNAL_ERROR', 'Unexpected error.');
  });
});

server.listen(PORT, () => {
  process.stdout.write(`Fixtures server on http://localhost:${PORT}\n`);
});
