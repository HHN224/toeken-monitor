import type { CollectorAvailability, Language, SourceFormat } from '../../shared/contracts';
import type { RangePreset, TokenBreakdown } from '../../shared/dashboard';

export type { Language };

export type RankingTab = 'client' | 'project' | 'model';
export type AvailabilityLabel = CollectorAvailability | 'unknown';
export type RankId = 'novice' | 'knight' | 'alchemist' | 'archmage' | 'titan';

export const languageStorageKey = 'usage-monitor:language';

/** Locale used for Intl formatting. English keeps the system default it always used. */
export function localeOf(language: Language): string | undefined {
  return language === 'zh' ? 'zh-CN' : undefined;
}

const en = {
  ranges: {
    today: 'Today',
    '7d': '7 days',
    '30d': '30 days',
    all: 'All time',
  } as Record<RangePreset, string>,
  tabs: {
    client: 'client',
    project: 'project',
    model: 'model',
  } as Record<RankingTab, string>,
  sourceFormats: {
    'generic-jsonl': 'Universal JSONL (Auto-detect)',
    'codex-jsonl': 'Codex JSONL',
    'claude-jsonl': 'Claude Code JSONL',
    'pi-jsonl': 'Pi Agent JSONL',
    'antigravity-dir': 'Antigravity Sessions',
    'dsh-zstd': 'DeepSeek Harness (.zstd)',
    'opencode-sqlite': 'OpenCode SQLite (.db)',
  } as Record<SourceFormat, string>,
  availability: {
    available: 'available',
    missing: 'missing',
    unsupported: 'unsupported',
    error: 'error',
    unknown: 'unknown',
  } as Record<AvailabilityLabel, string>,
  ranks: {
    novice: 'NOVICE SCRIBE',
    knight: 'PROMPT KNIGHT',
    alchemist: 'TOKEN ALCHEMIST',
    archmage: 'CONTEXT ARCHMAGE',
    titan: 'OVERCLOCK TITAN',
  } as Record<RankId, string>,
  tokenKinds: {
    cacheRead: 'Cache read',
    uncachedInput: 'Uncached input',
    cacheWrite: 'Cache write',
    output: 'Output',
  } as Record<keyof TokenBreakdown, string>,
  collectorMessages: {
    missingSource: 'Local source was not found.',
    readyForFirstImport: 'Ready for first import.',
    refreshFailed: 'Collector refresh failed; source content was not logged.',
    recordsNeedAttention: (count: number) => `${count} source records need attention.`,
  },

  localTime: 'Local time',
  usageOverview: 'Usage overview',
  dateRange: 'Date range',
  exportCsv: 'Export CSV',
  exporting: 'Exporting',
  refresh: 'Refresh',
  refreshing: 'Refreshing',
  switchToClassic: 'Switch to Classic',
  switchToPixel: 'Switch to Pixel RPG',
  pixelTheme: 'PIXEL RPG',
  classicTheme: 'CLASSIC',
  crtOn: 'CRT ON',
  crtOff: 'CRT OFF',
  edgeDock: 'Edge Dock',
  expandDock: 'Expand Edge Dock',
  collapseDock: 'Collapse to edge',
  dockSettings: 'Display settings',
  returnToMain: 'Return to full window',
  moveDock: 'Drag to move',
  dockToday: 'Today',
  dockWeek: '7 Days',
  dockMonth: '30-day tokens',
  dockAgents: 'Agent breakdown',
  dockEvents: 'Usage events',
  autoCollapse: 'Collapse on blur',
  languageEnglish: 'EN',
  languageChinese: '中文',
  switchToEnglish: 'Switch language to English',
  switchToChinese: 'Switch language to Simplified Chinese',

  heroTitle: 'Every agent. One honest usage picture.',
  heroBody:
    'Local response metadata only—normalized across clients without copying prompts, replies, code, or tool output.',
  refreshFailed: 'Refresh failed',
  done: 'Done',
  localOperationFailed: 'Local operation failed. Check file access and try again.',

  usageSummary: 'Usage summary',
  normalizedTokens: 'Normalized tokens',
  normalizedCoverage: (percent: string) => `${percent} normalized coverage`,
  apiEquivalentCost: 'API-equivalent cost',
  priceCoverage: (percent: string) => `${percent} exact price coverage`,
  unknown: 'Unknown',
  usageEvents: 'Usage events',
  responsesNotTurns: 'Model responses, not user turns',
  cacheHitRate: 'Cache hit rate',

  responses: (count: string) => `${count} responses`,
  measuredResponses: (count: string) => `${count} measured responses`,

  observedUsage: 'Observed usage',
  todayTokenActivity: "Today's token activity",
  tokenTrend: 'Token trend',
  smoothedTrend: (minutes: string) => `Smoothed trend · ${minutes} active minutes`,
  activeDays: (days: string) => `${days} active days`,
  byClient: 'By client',
  total: 'Total',
  noUsageInRange: 'No usage in this range yet.',

  efficiency: 'Efficiency',
  cacheBreakdown: 'Cache breakdown',
  ofMeasuredInputReused: 'of measured input reused',
  cachedAndFresh: (cached: string, fresh: string) => `${cached} cached · ${fresh} fresh`,
  measuredResponsesSummary: (measured: string, total: string) =>
    `Measured on ${measured} of ${total} responses`,
  cachedTokens: (tokens: string) => `${tokens} cached`,
  noComparableCacheData: 'No comparable cache data in this range.',

  attribution: 'Attribution',
  whereUsageCameFrom: 'Where usage came from',
  noAttributionData: 'No attribution data in this range.',

  extensibleSources: 'Extensible sources',
  collectorHealth: 'Collector health',
  readyCount: (ready: string, total: string) => `${ready}/${total} ready`,
  addAgent: 'Add agent',
  custom: 'custom',
  removeSource: (name: string) => `Remove ${name}`,
  drilldown: 'Drill-down',
  recentSessions: 'Recent sessions',
  unknownModel: 'Unknown model',
  noRecentSessions: 'No recent sessions in this range.',

  registryEyebrow: 'Extensible agent registry',
  addCustomAgentSource: 'Add custom agent source',
  closeDialog: 'Close dialog',
  agentDisplayName: 'Agent display name',
  agentDisplayNamePlaceholder: 'e.g. Cursor, Aider, Cline, My Agent',
  logFormat: 'Log format',
  logLocation: 'Local log directory or file',
  logLocationPlaceholder: '~/.my-agent/sessions or C:\\path\\to\\logs',
  browse: 'Browse',
  accentColor: 'Accent color',
  selectColor: (hex: string) => `Select color ${hex}`,
  privacyNote:
    'Read-only local scan. Only allowlisted token metadata is imported — prompts and code are never stored.',
  cancel: 'Cancel',
  syncing: 'Syncing…',
  addAndSync: 'Add & Sync',

  lastSynchronized: (when: string) => `Last synchronized ${when}`,
  loadingLocalMetadata: 'Loading local usage metadata…',
  importedHistoryStaysLocal: 'Imported history stays local.',
  deleteImportedData: 'Delete imported data',
  deleting: 'Deleting',
  confirmDelete:
    'Delete all imported usage metadata? Existing source history will not be re-imported unless the local database is rebuilt.',
  deletedEvents: (count: string) => `Deleted ${count} imported usage events.`,
  exportedEvents: (count: string, file: string) => `Exported ${count} events to ${file}.`,
  addedCustomSource: (label: string) => `Added agent source "${label}".`,
  removedCustomSource: (label: string) => `Removed agent source "${label}".`,
  confirmRemoveCustomSource: (label: string) =>
    `Remove custom agent source "${label}"? Historical usage events remain local.`,

  actual: (tokens: string) => `Actual: ${tokens}`,
  actualMinute: (tokens: string) => `Actual minute: ${tokens}`,
  notSynchronizedYet: 'not synchronized yet',
  justNow: 'just now',
  minutesAgo: (count: number) => `${count}m ago`,
  hoursAgo: (count: number) => `${count}h ago`,
  daysAgo: (count: number) => `${count}d ago`,

  adventurerStatus: 'Adventurer status',
  experience: 'Experience',
  exp: 'EXP',
  maxLevel: 'MAX',
  tokensToNextLevel: (tokens: string, level: number) => `${tokens} tokens to Lv.${level}`,
  partyReady: (ready: string, total: string) => `${ready}/${total} PARTY READY`,
  tokenLoot: 'Token loot',
  tokensCount: (count: string) => `${count} tokens`,
  activityIntensity: 'Activity intensity',
};

export type Copy = typeof en;

const zh: Copy = {
  ranges: { today: '今天', '7d': '7 天', '30d': '30 天', all: '全部' },
  tabs: { client: '客户端', project: '项目', model: '模型' },
  sourceFormats: {
    'generic-jsonl': '通用 JSONL（自动识别）',
    'codex-jsonl': 'Codex JSONL',
    'claude-jsonl': 'Claude Code JSONL',
    'pi-jsonl': 'Pi Agent JSONL',
    'antigravity-dir': 'Antigravity 会话',
    'dsh-zstd': 'DeepSeek Harness (.zstd)',
    'opencode-sqlite': 'OpenCode SQLite (.db)',
  },
  availability: {
    available: '可用',
    missing: '未找到',
    unsupported: '不支持',
    error: '错误',
    unknown: '未知',
  },
  ranks: {
    novice: '新手抄写员',
    knight: '提示词骑士',
    alchemist: 'Token 炼金术士',
    archmage: '上下文大法师',
    titan: '超频泰坦',
  },
  tokenKinds: {
    cacheRead: '缓存读取',
    uncachedInput: '未缓存输入',
    cacheWrite: '缓存写入',
    output: '输出',
  },
  collectorMessages: {
    missingSource: '未找到本地数据源。',
    readyForFirstImport: '已就绪，等待首次导入。',
    refreshFailed: '采集器刷新失败；未记录源内容。',
    recordsNeedAttention: (count: number) => `有 ${count} 条源记录需要关注。`,
  },

  localTime: '本地时间',
  usageOverview: '用量总览',
  dateRange: '时间范围',
  exportCsv: '导出 CSV',
  exporting: '导出中',
  refresh: '刷新',
  refreshing: '刷新中',
  switchToClassic: '切换到经典主题',
  switchToPixel: '切换到像素 RPG 主题',
  pixelTheme: '像素 RPG',
  classicTheme: '经典',
  crtOn: 'CRT 开',
  crtOff: 'CRT 关',
  edgeDock: '贴边小窗',
  expandDock: '展开贴边小窗',
  collapseDock: '折叠到边缘',
  dockSettings: '显示项设置',
  returnToMain: '返回完整窗口',
  moveDock: '拖动小窗',
  dockToday: '今日',
  dockWeek: '7 天',
  dockMonth: '30 天 Token',
  dockAgents: '各 Agent 明细',
  dockEvents: '用量事件数',
  autoCollapse: '失焦自动折叠到边缘',
  languageEnglish: 'EN',
  languageChinese: '中文',
  switchToEnglish: '切换界面语言为 English',
  switchToChinese: '切换界面语言为简体中文',

  heroTitle: '每个 Agent，一份真实的用量全景。',
  heroBody: '仅使用本地响应元数据——跨客户端统一口径，不复制提示词、回复、代码或工具输出。',
  refreshFailed: '刷新失败',
  done: '已完成',
  localOperationFailed: '本地操作失败，请检查文件访问权限后重试。',

  usageSummary: '用量摘要',
  normalizedTokens: '归一化 Token',
  normalizedCoverage: (percent: string) => `归一化覆盖率 ${percent}`,
  apiEquivalentCost: 'API 等效费用',
  priceCoverage: (percent: string) => `精确计价覆盖率 ${percent}`,
  unknown: '未知',
  usageEvents: '用量事件',
  responsesNotTurns: '按模型回复计数，而非用户轮次',
  cacheHitRate: '缓存命中率',

  responses: (count: string) => `${count} 条回复`,
  measuredResponses: (count: string) => `已测量 ${count} 条回复`,

  observedUsage: '已观测用量',
  todayTokenActivity: '今日 Token 动态',
  tokenTrend: 'Token 趋势',
  smoothedTrend: (minutes: string) => `平滑趋势 · ${minutes} 个活跃分钟`,
  activeDays: (days: string) => `${days} 个活跃日`,
  byClient: '按客户端',
  total: '总计',
  noUsageInRange: '该时间范围内暂无用量。',

  efficiency: '效率',
  cacheBreakdown: '缓存明细',
  ofMeasuredInputReused: '已测量输入中被复用',
  cachedAndFresh: (cached: string, fresh: string) => `${cached} 缓存 · ${fresh} 未缓存`,
  measuredResponsesSummary: (measured: string, total: string) =>
    `共 ${total} 条回复，已测量 ${measured} 条`,
  cachedTokens: (tokens: string) => `缓存 ${tokens}`,
  noComparableCacheData: '该时间范围内暂无可比缓存数据。',

  attribution: '用量归属',
  whereUsageCameFrom: '用量来源分布',
  noAttributionData: '该时间范围内暂无归属数据。',

  extensibleSources: '可扩展数据源',
  collectorHealth: '采集器状态',
  readyCount: (ready: string, total: string) => `${ready}/${total} 就绪`,
  addAgent: '添加 Agent',
  custom: '自定义',
  removeSource: (name: string) => `移除 ${name}`,
  drilldown: '下钻明细',
  recentSessions: '最近会话',
  unknownModel: '未知模型',
  noRecentSessions: '该时间范围内暂无最近会话。',

  registryEyebrow: '可扩展 Agent 注册表',
  addCustomAgentSource: '添加自定义 Agent 数据源',
  closeDialog: '关闭对话框',
  agentDisplayName: 'Agent 显示名称',
  agentDisplayNamePlaceholder: '例如：Cursor、Aider、Cline、My Agent',
  logFormat: '日志格式',
  logLocation: '本地日志目录或文件',
  logLocationPlaceholder: '例如：~/.my-agent/sessions 或 C:\\path\\to\\logs',
  browse: '浏览',
  accentColor: '强调色',
  selectColor: (hex: string) => `选择颜色 ${hex}`,
  privacyNote: '仅进行本地只读扫描。只导入白名单内的 Token 元数据——提示词和代码永远不会被存储。',
  cancel: '取消',
  syncing: '同步中…',
  addAndSync: '添加并同步',

  lastSynchronized: (when: string) => `最近同步：${when}`,
  loadingLocalMetadata: '正在加载本地用量元数据…',
  importedHistoryStaysLocal: '导入的历史数据仅保存在本机。',
  deleteImportedData: '删除导入的数据',
  deleting: '删除中',
  confirmDelete: '删除所有已导入的用量元数据？除非重建本地数据库，否则现有源历史记录不会再次导入。',
  deletedEvents: (count: string) => `已删除 ${count} 条导入的用量事件。`,
  exportedEvents: (count: string, file: string) => `已将 ${count} 条事件导出至 ${file}。`,
  addedCustomSource: (label: string) => `已添加 Agent 数据源“${label}”。`,
  removedCustomSource: (label: string) => `已移除 Agent 数据源“${label}”。`,
  confirmRemoveCustomSource: (label: string) =>
    `确定移除自定义 Agent 数据源“${label}”？历史用量事件仍保留在本机。`,

  actual: (tokens: string) => `实际：${tokens}`,
  actualMinute: (tokens: string) => `实际分钟值：${tokens}`,
  notSynchronizedYet: '尚未同步',
  justNow: '刚刚',
  minutesAgo: (count: number) => `${count} 分钟前`,
  hoursAgo: (count: number) => `${count} 小时前`,
  daysAgo: (count: number) => `${count} 天前`,

  adventurerStatus: '冒险者状态',
  experience: '经验值',
  exp: 'EXP',
  maxLevel: '满级',
  tokensToNextLevel: (tokens: string, level: number) => `距 Lv.${level} 还需 ${tokens} Token`,
  partyReady: (ready: string, total: string) => `${ready}/${total} 队伍就绪`,
  tokenLoot: 'Token 战利品',
  tokensCount: (count: string) => `${count} Token`,
  activityIntensity: '活跃强度',
};

export const copy: Record<Language, Copy> = { en, zh };

/**
 * Collector diagnostics are stored verbatim in SQLite, so translate the known
 * display messages at render time and fall back to the original diagnostic.
 */
export function localizeCollectorMessage(message: string, language: Language): string {
  const localized = copy[language].collectorMessages;
  if (message === en.collectorMessages.missingSource) return localized.missingSource;
  if (message === en.collectorMessages.readyForFirstImport) return localized.readyForFirstImport;
  if (message === en.collectorMessages.refreshFailed) return localized.refreshFailed;
  const attention = /^(\d+) source records need attention\.$/.exec(message);
  if (attention) return localized.recordsNeedAttention(Number(attention[1]));
  return message;
}
