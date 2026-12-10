import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { DeliveryRepository } from '../../domain/ports/delivery-repository';
import type { DeliveryView } from '../../domain/value-objects/delivery-view';
import { DeliveryMapper } from './delivery-mapper';

@Injectable()
export class PrismaDeliveryRepository implements DeliveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<DeliveryView | null> {
    const record = await this.prisma.delivery.findUnique({
      where: { id },
      include: { transaction: true },
    });
    return record && DeliveryMapper.toView(record);
  }

  async findByTransactionId(
    transactionId: string,
  ): Promise<DeliveryView | null> {
    const record = await this.prisma.delivery.findUnique({
      where: { transactionId },
      include: { transaction: true },
    });
    return record && DeliveryMapper.toView(record);
  }
}
