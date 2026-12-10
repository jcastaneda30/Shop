import {
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Clock } from '../../../shared/domain/ports/clock';
import type { ReleaseStockUseCase } from '../../application/use-cases/release-stock-use-case';

/**
 * Driving adapter of UC-12: runs the stock release every `intervalMs`. Runs
 * never overlap (a tick during a run is skipped) and a failed run is logged
 * without stopping the next ones. One fixed interval needs no scheduling library.
 */
export class StockReleaseScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(StockReleaseScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | null = null;

  constructor(
    private readonly releaseStock: ReleaseStockUseCase,
    private readonly clock: Clock,
    private readonly intervalMs: number,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => this.tick(), this.intervalMs);
  }

  /** Stops the ticks and waits for the current run, so it does not outlive the database connection. */
  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  private tick(): void {
    if (this.running) return;
    this.running = this.run().finally(() => {
      this.running = null;
    });
  }

  private async run(): Promise<void> {
    try {
      const result = await this.releaseStock.execute(this.clock.now());
      if (!result.ok) return;
      const { expired, released, unconfirmed } = result.value;
      for (const transactionId of unconfirmed) {
        this.logger.warn(
          `Transaction ${transactionId} expired without the gateway confirming its payment`,
        );
      }
      if (expired + released > 0) {
        this.logger.log(`Expired ${expired}, released stock of ${released}`);
      }
    } catch (error) {
      this.logger.error(
        `Stock release run failed: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }
}
