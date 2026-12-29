import { localeOf, type Language } from './i18n';

export function formatCacheRate(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatPercent(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatInteger(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language)).format(value);
}

export function formatCompact(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(language === 'en' ? 'en-US' : 'zh-CN', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatTokens(value: number, language: Language = 'en'): string {
  return value < 10_000 ? formatInteger(value, language) : formatCompact(value, language);
}

export function formatCost(microusd: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: microusd < 10_000 ? 4 : 2,
  }).format(microusd / 1_000_000);
}
