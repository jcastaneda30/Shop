import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { ConfigModule } from './shared/infrastructure/config/config.module';
import { PrismaModule } from './shared/infrastructure/prisma/prisma.module';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
