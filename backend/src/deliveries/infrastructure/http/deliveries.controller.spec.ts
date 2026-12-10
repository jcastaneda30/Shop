import { HttpException } from '@nestjs/common';
import { SHIPPING_ADDRESS } from '../../../../test/support/transaction-fixtures';
import { err, ok } from '../../../shared/domain/result';
import type { GetDeliveryUseCase } from '../../application/use-cases/get-delivery-use-case';
import { DeliveriesController } from './deliveries.controller';

describe('DeliveriesController', () => {
  const getDelivery = { execute: jest.fn() };
  const controller = new DeliveriesController(
    getDelivery as unknown as GetDeliveryUseCase,
  );
  const createdAt = new Date('2026-12-10T10:05:00Z');

  it('maps the delivery with the masked phone, by ID and by transaction', async () => {
    getDelivery.execute.mockResolvedValue(
      ok({
        id: 'd1',
        transactionId: 'tx1',
        status: 'PENDING',
        shippingAddress: SHIPPING_ADDRESS,
        createdAt,
        shippedAt: null,
        deliveredAt: null,
      }),
    );

    const byId = await controller.byId('d1');
    const byTransaction = await controller.byTransaction('tx1');

    expect(byId).toEqual({
      id: 'd1',
      transactionId: 'tx1',
      status: 'PENDING',
      recipientName: 'Jane Doe',
      recipientPhone: '*********4567',
      addressLine1: 'Calle 123 # 45-67',
      addressLine2: 'Apto 301',
      city: 'Medellín',
      region: 'Antioquia',
      postalCode: '050021',
      country: 'CO',
      createdAt: createdAt.toISOString(),
      shippedAt: null,
      deliveredAt: null,
    });
    expect(byTransaction).toEqual(byId);
    expect(getDelivery.execute.mock.calls).toEqual([
      [{ by: 'id', deliveryId: 'd1' }],
      [{ by: 'transaction', transactionId: 'tx1' }],
    ]);
  });

  it('answers 404 DELIVERY_NOT_FOUND', async () => {
    getDelivery.execute.mockResolvedValue(err({ code: 'DELIVERY_NOT_FOUND' }));

    await expect(controller.byId('d1')).rejects.toMatchObject({
      status: 404,
    } as Partial<HttpException>);
  });
});
