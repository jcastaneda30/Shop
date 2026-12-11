// Dummy catalog. Fixed IDs keep the seed idempotent and let tests refer to products.
export type SeedImage = { altText: string };
export type SeedProduct = {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  images: SeedImage[];
};

const views = (name: string, count: number): SeedImage[] =>
  ['Front view', 'Side view', 'Back view', 'Detail', 'In use']
    .slice(0, count)
    .map((view) => ({ altText: `${name}: ${view.toLowerCase()}` }));

const product = (
  index: number,
  name: string,
  description: string,
  priceInCents: number,
  stock: number,
  imageCount: number,
): SeedProduct => ({
  id: `6f1c1f9e-6f5e-4a51-9a59-${index.toString().padStart(12, '0')}`,
  name,
  description,
  priceInCents,
  stock,
  images: views(name, imageCount),
});

export const SEED_PRODUCTS: SeedProduct[] = [
  product(
    1,
    'Wireless Headphones',
    'Over-ear headphones with noise cancelling and 30 hours of battery.',
    25000000,
    12,
    3,
  ),
  product(
    2,
    'Mechanical Keyboard',
    'Tenkeyless keyboard with hot-swappable brown switches.',
    38000000,
    8,
    4,
  ),
  product(
    3,
    'Smart Watch',
    'Fitness tracking, heart rate and GPS in a light aluminium case.',
    54000000,
    5,
    3,
  ),
  product(
    4,
    'Bluetooth Speaker',
    'Water-resistant portable speaker with deep bass.',
    18000000,
    20,
    2,
  ),
  product(
    5,
    'Gaming Mouse',
    'Ergonomic mouse with a 26 000 DPI sensor and six buttons.',
    15000000,
    15,
    3,
  ),
  product(
    6,
    'USB-C Hub',
    'Seven-in-one hub with HDMI, SD card reader and 100 W charging.',
    9000000,
    25,
    2,
  ),
  product(
    7,
    'Webcam HD',
    'Full HD webcam with autofocus and a privacy shutter.',
    21000000,
    0,
    2,
  ),
  product(
    8,
    'Laptop Stand',
    'Adjustable aluminium stand for laptops up to 17 inches.',
    12000000,
    1,
    3,
  ),
  product(
    9,
    'Desk Lamp',
    'LED lamp with five colour temperatures and a USB port.',
    11000000,
    10,
    2,
  ),
  product(
    10,
    'Coffee Grinder',
    'Burr grinder with eighteen grind settings.',
    26000000,
    6,
    4,
  ),
  product(
    11,
    'Backpack',
    'Water-repellent backpack with a padded laptop pocket.',
    17000000,
    14,
    5,
  ),
  product(
    12,
    'Running Shoes',
    'Lightweight running shoes with a cushioned sole.',
    32000000,
    9,
    4,
  ),
  product(
    13,
    'Yoga Mat',
    'Non-slip yoga mat, 6 mm thick, with a carry strap.',
    8000000,
    18,
    2,
  ),
  product(
    14,
    'Water Bottle',
    'Insulated steel bottle that keeps drinks cold for 24 hours.',
    6000000,
    22,
    2,
  ),
  product(
    15,
    'Sunglasses',
    'Polarized sunglasses with UV400 protection.',
    14000000,
    7,
    3,
  ),
  product(
    16,
    'Electric Toothbrush',
    'Sonic toothbrush with three modes and a travel case.',
    19000000,
    11,
    3,
  ),
  product(
    17,
    'Portable Charger',
    '20 000 mAh power bank with fast charging.',
    13000000,
    16,
    2,
  ),
  product(
    18,
    'Tablet Case',
    'Folding case with a stand and a pencil holder.',
    7000000,
    4,
    3,
  ),
  product(
    19,
    'Action Camera',
    '4K action camera, waterproof to 10 metres.',
    72000000,
    3,
    5,
  ),
  product(
    20,
    'Air Fryer',
    'Five-litre air fryer with eight presets.',
    41000000,
    2,
    3,
  ),
];

export const imageObjectKey = (productId: string, position: number): string =>
  `products/${productId}/${position}.webp`;
