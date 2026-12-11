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
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiErrorResponses } from '../../../shared/infrastructure/http/error-response.dto';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetCustomerUseCase } from '../../application/use-cases/get-customer-use-case';
import { RegisterCustomerUseCase } from '../../application/use-cases/register-customer-use-case';
import { CreateCustomerRequestDto } from './dto/create-customer-request.dto';
import { CustomerResponseDto } from './dto/customer-response.dto';

@ApiTags('customers')
@Controller('customers')
export class CustomersController {
  constructor(
    private readonly registerCustomer: RegisterCustomerUseCase,
    private readonly getCustomer: GetCustomerUseCase,
  ) {}

  /** 201 when the customer is created, 200 when an existing email is updated. */
  @Post()
  @ApiOperation({ summary: 'Register the guest customer who pays' })
  @ApiCreatedResponse({
    type: CustomerResponseDto,
    description: 'The customer was created.',
  })
  @ApiOkResponse({
    type: CustomerResponseDto,
    description: 'The email already existed; its name and phone were updated.',
  })
  @ApiErrorResponses('VALIDATION_ERROR')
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
  @ApiOperation({ summary: 'Get a customer, with the contact data masked' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CustomerResponseDto })
  @ApiErrorResponses('VALIDATION_ERROR', 'CUSTOMER_NOT_FOUND')
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CustomerResponseDto> {
    const result = await this.getCustomer.execute({ customerId: id });
    return sendResult(result, (customer) => CustomerResponseDto.from(customer));
  }
}
