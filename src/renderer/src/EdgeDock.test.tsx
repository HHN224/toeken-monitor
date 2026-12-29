// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  DockStateSchema,
  type DockState,
  type DockCommand,
  type DockSummary,
} from '../../shared/dock';
import { EdgeDock } from './EdgeDock';

const today = { tokens: 123456, cacheRate: null, costMicrousd: null, events: 20 };
const summary: DockSummary = {
  today,
  week: {
    tokens: 654321,
    events: 88,
    cacheRate: 0.755,
    costMicrousd: 2500000,
    agents: [{ id: 'codex', label: 'Codex', tokens: 125000, color: '#88ff22' }],
  },
  month: { ...today, tokens: 3456789 },
};

function setup(expanded = true) {
  let state = DockStateSchema.parse({ expanded, theme: 'pixel', language: 'zh' });
  let emit: (state: DockState) => void;
  const unsubscribe = vi.fn();
  const command = vi.fn((input: DockCommand) => {
    if (input.type === 'option')
      state = { ...state, options: { ...state.options, [input.key]: input.enabled } };
    if (input.type === 'expand' || input.type === 'collapse')
      state = { ...state, expanded: input.type === 'expand' };
    emit(state);
  });
  const getSummary = vi.fn().mockResolvedValue(summary);
  const api = {
    command,
    getSummary,
    subscribe(listener: typeof emit) {
      emit = listener;
      emit(state);
      return unsubscribe;
    },
  };
  const { unmount } = render(<EdgeDock api={api} />);
  return {
    command,
    getSummary,
    unmount,
    unsubscribe,
    update: (next: Partial<DockState>) =>
      act(() => {
        state = { ...state, ...next };
        emit(state);
      }),
  };
}
function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

afterEach(cleanup);
describe('Edge Dock', () => {
  it('only queries usage when expanded and returns to the full window', async () => {
    const { command, getSummary, unmount, unsubscribe } = setup(false);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(getSummary).not.toHaveBeenCalled();
    click('展开贴边小窗');
    expect(await screen.findByText('123,456')).toBeInTheDocument();
    expect(screen.getByText('654,321')).toBeInTheDocument();
    expect(screen.getByText('今日 Token')).toBeInTheDocument();
    expect(screen.getByText('7 天 Token')).toBeInTheDocument();
    expect(screen.queryByText('30 天 Token')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Codex')).not.toBeInTheDocument();
    click('返回完整窗口');
    expect(command).toHaveBeenLastCalledWith({ type: 'restore' });
    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
  it('updates all optional metrics without extra reads and keeps settings across collapse', async () => {
    const { command, getSummary } = setup();
    await screen.findByText('123,456');
    click('显示项设置');
    expect(screen.getByLabelText('失焦自动折叠到边缘')).toBeChecked();
    for (const checkbox of screen.getAllByRole('checkbox')) fireEvent.click(checkbox);
    expect(command).toHaveBeenCalledWith({
      type: 'option',
      key: 'autoCollapseOnBlur',
      enabled: false,
    });
    fireEvent.keyDown(screen.getByLabelText('30 天 Token'), { key: 'Escape' });
    expect(screen.getByText('3,456,789')).toBeInTheDocument();
    const table = within(screen.getByRole('table'));
    expect(table.getByText(/\$2\.50/)).toBeInTheDocument();
    expect(table.getByText('75.5%')).toBeInTheDocument();
    expect(table.getAllByText('—')).toHaveLength(2);
    expect(table.getByText('20')).toBeInTheDocument();
    expect(table.getByText('88')).toBeInTheDocument();
    expect(getSummary).toHaveBeenCalledOnce();
    click('折叠到边缘');
    click('展开贴边小窗');
    expect(await screen.findByText('Codex')).toBeInTheDocument();
  });
  it('applies live appearance and edge changes, handles refresh failure and retries', async () => {
    const { getSummary, update } = setup();
    await screen.findByText('123,456');
    expect(document.documentElement.dataset.theme).toBe('pixel');
    update({ language: 'en', theme: 'classic', edge: 'left' });
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dataset.theme).toBe('classic');
    expect(screen.getByRole('main')).toHaveAttribute('data-edge', 'left');
    expect(screen.getByText('Today')).toBeInTheDocument();
    getSummary.mockRejectedValueOnce(new Error());
    click('Refresh');
    expect(await screen.findByRole('alert')).toHaveTextContent('Refresh failed');
    getSummary.mockResolvedValueOnce({ ...summary, today: { ...today, tokens: 999 } });
    click('Refresh');
    expect(await screen.findByText('999')).toBeInTheDocument();
    expect(getSummary).toHaveBeenLastCalledWith(true);
    click('Collapse to edge');
    expect(screen.getByTitle('Expand Edge Dock')).toBeInTheDocument();
  });
});
