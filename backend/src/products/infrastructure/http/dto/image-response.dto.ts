import type { ImageView } from '../../../application/image-view';

export class ImageResponseDto {
  url: string;
  altText: string;
  width: number;
  height: number;
  position: number;

  static from(image: ImageView): ImageResponseDto {
    return Object.assign(new ImageResponseDto(), {
      url: image.url,
      altText: image.altText,
      width: image.width,
      height: image.height,
      position: image.position,
    });
  }
}
