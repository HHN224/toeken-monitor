export interface CatalogEntry {
  id: string;
  provider: string;
  model: string;
  displayName: string;
  catalogVersion: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  uncachedInputMicrousdPerMillion: number;
  cacheReadMicrousdPerMillion: number;
  cacheWriteMicrousdPerMillion: number | null;
  outputMicrousdPerMillion: number;
  longContextThreshold: number | null;
  longInputMultiplier: number;
  longOutputMultiplier: number;
}

export const priceCatalog: CatalogEntry[] = [
  {
    id: 'openai:gpt-5.5:2026-05-28:v1',
    provider: 'openai',
    model: 'gpt-5.5',
    displayName: 'GPT-5.5',
    catalogVersion: 1,
    effectiveFrom: '2026-05-28T00:00:00.000Z',
    effectiveTo: null,
    uncachedInputMicrousdPerMillion: 5_000_000,
    cacheReadMicrousdPerMillion: 500_000,
    cacheWriteMicrousdPerMillion: null,
    outputMicrousdPerMillion: 30_000_000,
    longContextThreshold: 272_000,
    longInputMultiplier: 2,
    longOutputMultiplier: 1.5,
  },
  {
    id: 'openai:gpt-5.6-sol:2026-07-09:v1',
    provider: 'openai',
    model: 'gpt-5.6-sol',
    displayName: 'GPT-5.6 Sol',
    catalogVersion: 1,
    effectiveFrom: '2026-07-09T00:00:00.000Z',
    effectiveTo: null,
    uncachedInputMicrousdPerMillion: 5_000_000,
    cacheReadMicrousdPerMillion: 500_000,
    cacheWriteMicrousdPerMillion: 6_250_000,
    outputMicrousdPerMillion: 30_000_000,
    longContextThreshold: 272_000,
    longInputMultiplier: 2,
    longOutputMultiplier: 1.5,
  },
  {
    id: 'openai:gpt-5.6-terra:2026-07-09:v1',
    provider: 'openai',
    model: 'gpt-5.6-terra',
    displayName: 'GPT-5.6 Terra',
    catalogVersion: 1,
    effectiveFrom: '2026-07-09T00:00:00.000Z',
    effectiveTo: null,
    uncachedInputMicrousdPerMillion: 2_500_000,
    cacheReadMicrousdPerMillion: 250_000,
    cacheWriteMicrousdPerMillion: 3_125_000,
    outputMicrousdPerMillion: 15_000_000,
    longContextThreshold: 272_000,
    longInputMultiplier: 2,
    longOutputMultiplier: 1.5,
  },
];
