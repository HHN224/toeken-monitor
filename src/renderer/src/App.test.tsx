// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BootstrapState } from '../../shared/contracts';
import { App } from './App';

const bootstrap: BootstrapState = {
  appVersion: '0.1.0',
  platform: 'win32',
  databaseReady: false,
  collectors: [
    {
      id: 'codex',
      availability: 'missing',
      lastSuccessfulSyncAt: null,
      message: 'Collector discovery has not run yet.',
    },
  ],
};

describe('App', () => {
  beforeEach(() => {
    window.usageMonitor = {
      getBootstrapState: vi.fn().mockResolvedValue(bootstrap),
    };
  });

  it('loads bootstrap state through the restricted preload API', async () => {
    render(<App />);

    expect(await screen.findByText('Codex')).toBeInTheDocument();
    expect(screen.getByText('v0.1.0')).toBeInTheDocument();
    expect(window.usageMonitor.getBootstrapState).toHaveBeenCalledOnce();
  });
});
