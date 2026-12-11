import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';

export const DOCS_PATH = 'docs';

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Shop API')
    .setDescription(
      'Products, checkout and card payments through a payment gateway sandbox. ' +
        'Amounts are integers in cents (COP). Every error has the body ' +
        '`{ statusCode, code, message, details? }`.',
    )
    .setVersion('1.0')
    .build();
  return SwaggerModule.createDocument(app, config);
}

/** Public on purpose: the requirements ask for a public Swagger URL. */
export function setupSwagger(app: INestApplication): void {
  SwaggerModule.setup(DOCS_PATH, app, () => buildOpenApiDocument(app), {
    jsonDocumentUrl: `${DOCS_PATH}-json`,
  });
}
