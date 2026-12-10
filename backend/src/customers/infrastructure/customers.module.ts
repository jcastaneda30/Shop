import { Module } from '@nestjs/common';
import { GetCustomerUseCase } from '../application/use-cases/get-customer-use-case';
import { RegisterCustomerUseCase } from '../application/use-cases/register-customer-use-case';
import {
  CUSTOMER_REPOSITORY,
  type CustomerRepository,
} from '../domain/ports/customer-repository';
import { CustomersController } from './http/customers.controller';
import { PrismaCustomerRepository } from './persistence/prisma-customer-repository';

@Module({
  controllers: [CustomersController],
  providers: [
    { provide: CUSTOMER_REPOSITORY, useClass: PrismaCustomerRepository },
    {
      provide: RegisterCustomerUseCase,
      useFactory: (customers: CustomerRepository) =>
        new RegisterCustomerUseCase(customers),
      inject: [CUSTOMER_REPOSITORY],
    },
    {
      provide: GetCustomerUseCase,
      useFactory: (customers: CustomerRepository) =>
        new GetCustomerUseCase(customers),
      inject: [CUSTOMER_REPOSITORY],
    },
  ],
  exports: [CUSTOMER_REPOSITORY],
})
export class CustomersModule {}
