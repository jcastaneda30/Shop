import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetDeliveryUseCase } from '../../application/use-cases/get-delivery-use-case';
import { DeliveryResponseDto } from './dto/delivery-response.dto';

const uuid = new ParseUUIDPipe({ version: '4' });

// Both routes live here, not in the transactions controller, so the deliveries
// module depends on the transactions module and never the other way around.
@Controller()
export class DeliveriesController {
  constructor(private readonly getDelivery: GetDeliveryUseCase) {}

  @Get('deliveries/:id')
  async byId(@Param('id', uuid) id: string): Promise<DeliveryResponseDto> {
    const result = await this.getDelivery.execute({ by: 'id', deliveryId: id });
    return sendResult(result, (delivery) => DeliveryResponseDto.from(delivery));
  }

  @Get('transactions/:id/delivery')
  async byTransaction(
    @Param('id', uuid) id: string,
  ): Promise<DeliveryResponseDto> {
    const result = await this.getDelivery.execute({
      by: 'transaction',
      transactionId: id,
    });
    return sendResult(result, (delivery) => DeliveryResponseDto.from(delivery));
  }
}
