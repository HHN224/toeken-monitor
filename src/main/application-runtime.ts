import { join } from 'node:path';

import type { DatabaseSync } from 'node:sqlite';

import type { AddCustomSourceInput, AgentClientId, BootstrapState } from '../shared/contracts';
import type { DeleteResult } from '../shared/data-management';
import type { DashboardOverview, RangePreset } from '../shared/dashboard';
import { SourceRegistry } from './collectors/source-registry';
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
    private readonly sources: SourceRegistry,
    private readonly ingestion: IngestionService,
    private readonly pricing: PricingService,
    private readonly dashboard: DashboardQuery,
    private readonly dataManagement: DataManagementService,
    private readonly appVersion: string,
  ) {}

  public static async create(
    userDataDirectory: string,
    homeDirectory: string,
    appVersion: string,
  ): Promise<ApplicationRuntime> {
    const hasher = await loadIdentityHasher(userDataDirectory);
    const database = openMonitorDatabase(join(userDataDirectory, 'usage-monitor.db'));
    const sources = new SourceRegistry(database, homeDirectory);
    return new ApplicationRuntime(
      database,
      sources,
      new IngestionService(database, homeDirectory, hasher),
      new PricingService(database),
      new DashboardQuery(database, sources),
      new DataManagementService(database),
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
    return {
      appVersion: this.appVersion,
      platform: 'win32',
      databaseReady: true,
      ...this.sources.snapshot(),
    };
  }

  public dockSummary() {
    return this.dashboard.dockSummary();
  }

  public overview(range: RangePreset): DashboardOverview {
    return this.dashboard.overview(range);
  }

  public async addCustomSource(
    input: AddCustomSourceInput,
    range: RangePreset,
  ): Promise<DashboardOverview> {
    await this.activeRefresh;
    this.sources.addCustomSource(input);
    await this.refresh();
    return this.dashboard.overview(range);
  }

  public async removeCustomSource(
    id: AgentClientId,
    range: RangePreset,
  ): Promise<DashboardOverview> {
    await this.activeRefresh;
    this.sources.removeCustomSource(id);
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
}
