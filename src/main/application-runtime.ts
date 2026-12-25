import { join } from 'node:path';

import type { DatabaseSync } from 'node:sqlite';

import type { BootstrapState, CollectorStatus } from '../shared/contracts';
import type { DeleteResult } from '../shared/data-management';
import type { DashboardOverview, RangePreset } from '../shared/dashboard';
import { discoverSources } from './collectors/discovery';
import { DashboardQuery } from './dashboard/dashboard-query';
import { openMonitorDatabase } from './database/connection';
import { DataManagementService, type CsvExport } from './data-management/data-management-service';
import { IngestionService } from './ingestion/ingestion-service';
import { PricingService } from './pricing/pricing-service';
import { loadIdentityHasher } from './security/identity-hasher';

export class ApplicationRuntime {
  private timer: ReturnType<typeof setInterval> | null = null;
  private activeRefresh: Promise<void> | null = null;

  private constructor(
    private readonly database: DatabaseSync,
    private readonly ingestion: IngestionService,
    private readonly pricing: PricingService,
    private readonly dashboard: DashboardQuery,
    private readonly dataManagement: DataManagementService,
    private readonly homeDirectory: string,
    private readonly appVersion: string,
  ) {}

  public static async create(
    userDataDirectory: string,
    homeDirectory: string,
    appVersion: string,
  ): Promise<ApplicationRuntime> {
    const hasher = await loadIdentityHasher(userDataDirectory);
    const database = openMonitorDatabase(join(userDataDirectory, 'usage-monitor.db'));
    return new ApplicationRuntime(
      database,
      new IngestionService(database, homeDirectory, hasher),
      new PricingService(database),
      new DashboardQuery(database),
      new DataManagementService(database),
      homeDirectory,
      appVersion,
    );
  }

  public start(): void {
    const refresh = () =>
      void this.refresh().catch(() => {
        console.warn('Background usage refresh failed.');
      });
    refresh();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(refresh, 30_000);
  }

  public async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    try {
      await this.activeRefresh;
    } finally {
      if (this.database.isOpen) this.database.close();
    }
  }

  public bootstrap(): BootstrapState {
    const stored = this.readCollectorStatuses();
    const collectors = stored.length > 0 ? stored : this.discoveryStatuses();
    return {
      appVersion: this.appVersion,
      platform: 'win32',
      databaseReady: true,
      collectors,
    };
  }

  public overview(range: RangePreset): DashboardOverview {
    return this.dashboard.overview(range);
  }

  public exportCsv(range: RangePreset): CsvExport {
    return this.dataManagement.exportCsv(range);
  }

  public async deleteImportedUsage(): Promise<DeleteResult> {
    await this.activeRefresh;
    return this.dataManagement.deleteImportedUsage();
  }

  public async refresh(): Promise<void> {
    if (this.activeRefresh) return this.activeRefresh;
    this.activeRefresh = this.runRefresh().finally(() => {
      this.activeRefresh = null;
    });
    return this.activeRefresh;
  }

  private async runRefresh(): Promise<void> {
    await this.ingestion.refresh();
    this.pricing.applyCatalog();
  }

  private readCollectorStatuses(): CollectorStatus[] {
    return this.database
      .prepare(
        `SELECT client, availability, last_successful_sync_at, message
           FROM collector_state
          ORDER BY client`,
      )
      .all()
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: value.client as CollectorStatus['id'],
          availability: value.availability as CollectorStatus['availability'],
          lastSuccessfulSyncAt: (value.last_successful_sync_at as string | null) ?? null,
          message: (value.message as string | null) ?? null,
        };
      });
  }

  private discoveryStatuses(): CollectorStatus[] {
    return discoverSources(this.homeDirectory).map((source) => ({
      id: source.client,
      availability: source.available ? 'available' : 'missing',
      lastSuccessfulSyncAt: null,
      message: source.available ? 'Ready for first import.' : 'Local source was not found.',
    }));
  }
}
