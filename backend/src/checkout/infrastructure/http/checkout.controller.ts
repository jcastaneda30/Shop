import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '../../../shared/infrastructure/http/error-response.dto';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetCheckoutConfigUseCase } from '../../application/use-cases/get-checkout-config-use-case';
import { CheckoutConfigResponseDto } from './dto/checkout-config-response.dto';

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly getCheckoutConfig: GetCheckoutConfigUseCase) {}

  @Get('config')
  @ApiOperation({
    summary: 'Get the payment gateway public key, acceptance tokens and fees',
  })
  @ApiOkResponse({ type: CheckoutConfigResponseDto })
  @ApiErrorResponses('PAYMENT_GATEWAY_UNAVAILABLE')
  async config(): Promise<CheckoutConfigResponseDto> {
    const result = await this.getCheckoutConfig.execute();
    return sendResult(result, (output) =>
      CheckoutConfigResponseDto.from(output),
    );
  }
}
