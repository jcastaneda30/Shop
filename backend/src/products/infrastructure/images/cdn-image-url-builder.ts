import { Inject, Injectable } from '@nestjs/common';
import {
  APP_CONFIG,
  type AppConfig,
} from '../../../shared/infrastructure/config/app-config';
import type { ImageUrlBuilder } from '../../domain/ports/image-url-builder';

@Injectable()
export class CdnImageUrlBuilder implements ImageUrlBuilder {
  private readonly baseUrl: string;

  constructor(@Inject(APP_CONFIG) config: Pick<AppConfig, 'imagesBaseUrl'>) {
    this.baseUrl = config.imagesBaseUrl.replace(/\/+$/, '');
  }

  build(objectKey: string): string {
    return `${this.baseUrl}/${objectKey.replace(/^\/+/, '')}`;
  }
}
