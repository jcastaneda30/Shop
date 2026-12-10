import type { ImageUrlBuilder } from '../domain/ports/image-url-builder';
import type { ProductImage } from '../domain/value-objects/product-image';

export type ImageView = {
  url: string;
  altText: string;
  width: number;
  height: number;
  position: number;
};

export const toImageView = (
  image: ProductImage,
  urls: ImageUrlBuilder,
): ImageView => ({
  url: urls.build(image.objectKey),
  altText: image.altText,
  width: image.width,
  height: image.height,
  position: image.position,
});
