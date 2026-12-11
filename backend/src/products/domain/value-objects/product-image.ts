/** An image of a product, stored in the images bucket under `objectKey`. Position 0 is the main image. */
export type ProductImage = {
  readonly objectKey: string;
  readonly altText: string;
  readonly width: number;
  readonly height: number;
  readonly position: number;
};
