import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../../shared/infrastructure/http/error-response.dto';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetDeliveryUseCase } from '../../application/use-cases/get-delivery-use-case';
import { DeliveryResponseDto } from './dto/delivery-response.dto';

const uuid = new ParseUUIDPipe({ version: '4' });

// Both routes live here, not in the transactions controller, so the deliveries
// module depends on the transactions module and never the other way around.
@ApiTags('deliveries')
@Controller()
export class DeliveriesController {
  constructor(private readonly getDelivery: GetDeliveryUseCase) {}

  @Get('deliveries/:id')
  @ApiOperation({ summary: 'Get a delivery' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: DeliveryResponseDto })
  @ApiErrorResponses('VALIDATION_ERROR', 'DELIVERY_NOT_FOUND')
  async byId(@Param('id', uuid) id: string): Promise<DeliveryResponseDto> {
    const result = await this.getDelivery.execute({ by: 'id', deliveryId: id });
    return sendResult(result, (delivery) => DeliveryResponseDto.from(delivery));
  }

  @Get('transactions/:id/delivery')
  @ApiOperation({
    summary: 'Get the delivery of a transaction (only approved ones have one)',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Transaction ID.' })
  @ApiOkResponse({ type: DeliveryResponseDto })
  @ApiErrorResponses(
    'VALIDATION_ERROR',
    'TRANSACTION_NOT_FOUND',
    'DELIVERY_NOT_FOUND',
  )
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
