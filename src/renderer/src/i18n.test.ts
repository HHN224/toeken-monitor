import { describe, expect, it } from 'vitest';

import { copy, localizeCollectorMessage } from './i18n';

describe('i18n', () => {
  it('localizes persisted collector diagnostics at render time', () => {
    expect(localizeCollectorMessage('Local source was not found.', 'zh')).toBe(
      '未找到本地数据源。',
    );
    expect(localizeCollectorMessage('Ready for first import.', 'zh')).toBe(
      '已就绪，等待首次导入。',
    );
    expect(localizeCollectorMessage('3 source records need attention.', 'zh')).toBe(
      '有 3 条源记录需要关注。',
    );
    expect(localizeCollectorMessage('Local source was not found.', 'en')).toBe(
      'Local source was not found.',
    );
    expect(localizeCollectorMessage('Unexpected diagnostic.', 'zh')).toBe('Unexpected diagnostic.');
  });

  it('keeps the English and Chinese catalogs structurally aligned', () => {
    expect(Object.keys(copy.zh).sort()).toEqual(Object.keys(copy.en).sort());
    for (const key of Object.keys(copy.en) as Array<keyof typeof copy.en>) {
      expect(typeof copy.zh[key]).toBe(typeof copy.en[key]);
    }
  });
});
