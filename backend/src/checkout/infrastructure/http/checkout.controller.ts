import { Controller, Get } from '@nestjs/common';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetCheckoutConfigUseCase } from '../../application/use-cases/get-checkout-config-use-case';
import { CheckoutConfigResponseDto } from './dto/checkout-config-response.dto';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly getCheckoutConfig: GetCheckoutConfigUseCase) {}

  @Get('config')
  async config(): Promise<CheckoutConfigResponseDto> {
    const result = await this.getCheckoutConfig.execute();
    return sendResult(result, (output) =>
      CheckoutConfigResponseDto.from(output),
    );
  }
}
