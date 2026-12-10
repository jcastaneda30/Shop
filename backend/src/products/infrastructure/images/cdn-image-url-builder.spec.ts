import { CdnImageUrlBuilder } from './cdn-image-url-builder';

describe('CdnImageUrlBuilder', () => {
  it.each([
    ['https://cdn.test', 'products/p1/0.webp'],
    ['https://cdn.test/', '/products/p1/0.webp'],
  ])('joins %s and %s with one slash', (imagesBaseUrl, key) => {
    expect(new CdnImageUrlBuilder({ imagesBaseUrl }).build(key)).toBe(
      'https://cdn.test/products/p1/0.webp',
    );
  });
});
