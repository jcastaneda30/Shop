import { ApiProperty } from '@nestjs/swagger';
import type { ImageView } from '../../../application/image-view';

export class ImageResponseDto {
  @ApiProperty({ format: 'uri' })
  url: string;

  @ApiProperty()
  altText: string;

  @ApiProperty({ example: 800 })
  width: number;

  @ApiProperty({ example: 800 })
  height: number;

  @ApiProperty({ example: 0, description: '0 is the main image.' })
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
