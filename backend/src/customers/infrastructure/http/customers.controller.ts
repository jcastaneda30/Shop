import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetCustomerUseCase } from '../../application/use-cases/get-customer-use-case';
import { RegisterCustomerUseCase } from '../../application/use-cases/register-customer-use-case';
import { CreateCustomerRequestDto } from './dto/create-customer-request.dto';
import { CustomerResponseDto } from './dto/customer-response.dto';

@Controller('customers')
export class CustomersController {
  constructor(
    private readonly registerCustomer: RegisterCustomerUseCase,
    private readonly getCustomer: GetCustomerUseCase,
  ) {}

  /** 201 when the customer is created, 200 when an existing email is updated. */
  @Post()
  async register(
    @Body() body: CreateCustomerRequestDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CustomerResponseDto> {
    const result = await this.registerCustomer.execute({
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
    });
    return sendResult(result, ({ customer, created }) => {
      response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
      return CustomerResponseDto.from(customer);
    });
  }

  @Get(':id')
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CustomerResponseDto> {
    const result = await this.getCustomer.execute({ customerId: id });
    return sendResult(result, (customer) => CustomerResponseDto.from(customer));
  }
}
