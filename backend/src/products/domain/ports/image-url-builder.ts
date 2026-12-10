export const IMAGE_URL_BUILDER = Symbol('ImageUrlBuilder');

export interface ImageUrlBuilder {
  build(objectKey: string): string;
}
