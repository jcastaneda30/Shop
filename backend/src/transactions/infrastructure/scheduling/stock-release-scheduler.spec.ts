import { Logger } from '@nestjs/common';
import { ok } from '../../../shared/domain/result';
import type {
  ReleaseStockOutput,
  ReleaseStockUseCase,
} from '../../application/use-cases/release-stock-use-case';
import { StockReleaseScheduler } from './stock-release-scheduler';

const INTERVAL_MS = 1000;
const now = new Date('2026-12-10T10:00:00Z');
const done = (output: Partial<ReleaseStockOutput> = {}) =>
  ok({ expired: 0, released: 0, unconfirmed: [], ...output });

describe('StockReleaseScheduler', () => {
  const execute = jest.fn<ReturnType<ReleaseStockUseCase['execute']>, [Date]>();
  let scheduler: StockReleaseScheduler;
  let warn: jest.SpyInstance;
  let logError: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    execute.mockReset().mockResolvedValue(done());
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    scheduler = new StockReleaseScheduler(
      { execute } as unknown as ReleaseStockUseCase,
      { now: () => now },
      INTERVAL_MS,
    );
    scheduler.onApplicationBootstrap();
  });

  afterEach(async () => {
    await scheduler.onApplicationShutdown();
    jest.useRealTimers();
  });

  it('runs the use case every interval with the current time', async () => {
    await jest.advanceTimersByTimeAsync(3 * INTERVAL_MS);

    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute).toHaveBeenCalledWith(now);
  });

  it('skips a tick while the previous run is still going', async () => {
    let finish = () => {};
    execute.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(done());
      }),
    );

    await jest.advanceTimersByTimeAsync(3 * INTERVAL_MS);
    expect(execute).toHaveBeenCalledTimes(1);

    finish();
    await jest.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('logs a failed run and keeps running', async () => {
    execute.mockRejectedValueOnce(new Error('database down'));

    await jest.advanceTimersByTimeAsync(2 * INTERVAL_MS);

    expect(logError).toHaveBeenCalled();
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('warns about each transaction expired without a confirmation from the gateway', async () => {
    execute.mockResolvedValueOnce(done({ expired: 1, unconfirmed: ['t1'] }));

    await jest.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('t1'));
  });

  it('stops on shutdown', async () => {
    await scheduler.onApplicationShutdown();
    await jest.advanceTimersByTimeAsync(3 * INTERVAL_MS);

    expect(execute).not.toHaveBeenCalled();
  });
});
