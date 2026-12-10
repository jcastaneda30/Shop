import { Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../../../shared/infrastructure/prisma/prisma-errors';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Customer } from '../../domain/entities/customer';
import type {
  CustomerContact,
  CustomerRepository,
} from '../../domain/ports/customer-repository';
import { CustomerMapper } from './customer-mapper';

@Injectable()
export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertByEmail(
    contact: CustomerContact,
  ): Promise<{ customer: Customer; created: boolean }> {
    try {
      return await this.upsertOnce(contact);
    } catch (error) {
      // Two first requests with the same email can race to create it; the
      // loser retries once and then finds the row and updates it.
      if (isUniqueViolation(error)) return this.upsertOnce(contact);
      throw error;
    }
  }

  async findById(id: string): Promise<Customer | null> {
    const record = await this.prisma.customer.findUnique({ where: { id } });
    return record && CustomerMapper.toDomain(record);
  }

  private upsertOnce(
    contact: CustomerContact,
  ): Promise<{ customer: Customer; created: boolean }> {
    const data = { fullName: contact.fullName, phone: contact.phone.value };
    const email = contact.email.value;
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.customer.findUnique({ where: { email } });
      const record = existing
        ? await tx.customer.update({ where: { email }, data })
        : await tx.customer.create({ data: { ...data, email } });
      return { customer: CustomerMapper.toDomain(record), created: !existing };
    });
  }
}
