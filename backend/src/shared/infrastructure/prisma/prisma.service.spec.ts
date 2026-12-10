import type { AppConfig } from '../config/app-config';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  const config = {
    databaseUrl: 'postgresql://shop:shop@localhost:5433/shop',
  } as AppConfig;

  it('connects on module init and disconnects on module destroy', async () => {
    const service = new PrismaService(config);
    const connect = jest.spyOn(service, '$connect').mockResolvedValue();
    const disconnect = jest.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connect).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
