import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { MAX_UNITS_PER_PURCHASE } from '../../../../shared/domain/value-objects/quantity';

export class QuoteQueryDto {
  @ApiProperty({ minimum: 1, maximum: MAX_UNITS_PER_PURCHASE })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_UNITS_PER_PURCHASE)
  quantity: number;
}
