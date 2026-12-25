import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import pkg from '../package.json' with { type: 'json' };

const executable = process.argv[2];
if (!executable) throw new Error('Pass the packaged executable path as the first argument.');

const pageUrl = 'monitor://app/index.html';
const port = 43_000 + (process.pid % 1_000);
const userDataDirectory = await mkdtemp(join(tmpdir(), 'usage-monitor-ui-repro-'));
const output = [];
let socket;
const child = spawn(
  executable,
  [`--remote-debugging-port=${port}`, `--user-data-dir=${userDataDirectory}`],
  {
    env: { ...process.env, ELECTRON_ENABLE_LOGGING: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  },
);

child.stdout.on('data', (chunk) => output.push(String(chunk)));
child.stderr.on('data', (chunk) => output.push(String(chunk)));

try {
  const target = await waitForPage(port);
  socket = await connect(target.webSocketDebuggerUrl);
  const send = createSender(socket);
  await send('Runtime.enable');
  const deadline = Date.now() + 15_000;
  let state;
  let passed = false;
  do {
    const response = await send('Runtime.evaluate', {
      expression: `({
        url: location.href,
        readyState: document.readyState,
        brand: document.querySelector('.brand')?.textContent ?? '',
        rootChildren: document.querySelector('#root')?.childElementCount ?? 0,
        hasError: !!document.querySelector('.notice-error')
      })`,
      returnByValue: true,
    });
    state = response.result.result.value;
    // The default HUD displays the version only after both startup IPC calls succeed.
    passed =
      state.url === pageUrl &&
      state.readyState === 'complete' &&
      state.rootChildren > 0 &&
      /personal usage monitor/i.test(state.brand) &&
      state.brand.endsWith(`v${pkg.version}`) &&
      !state.hasError;
    if (passed || state.hasError) break;
    await delay(150);
  } while (Date.now() < deadline);
  const processOutput = output.join('');
  if (/Unable to load preload|Uncaught |Error occurred in handler/.test(processOutput))
    passed = false;
  console.log(JSON.stringify({ passed, state }, null, 2));
  if (!passed) {
    console.error(processOutput.slice(-12_000));
    process.exitCode = 1;
  }
} finally {
  socket?.close();
  child.kill('SIGTERM');
  if (child.exitCode === null) await once(child, 'exit');
  await rm(userDataDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function waitForPage(port) {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page' && target.url === pageUrl);
      if (page) return page;
    } catch {
      // The debugging endpoint is not ready yet.
    }
    await delay(150);
  }
  throw new Error(`Packaged renderer did not expose a page.\n${output.join('').slice(-12_000)}`);
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const candidate = new WebSocket(url);
    candidate.addEventListener('open', () => resolve(candidate), { once: true });
    candidate.addEventListener('error', reject, { once: true });
  });
}

function createSender(webSocket) {
  let nextId = 1;
  const pending = new Map();
  webSocket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const handler = pending.get(message.id);
    if (!handler) return;
    pending.delete(message.id);
    if (message.error) handler.reject(new Error(JSON.stringify(message.error)));
    else handler.resolve(message);
  });

  return (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      webSocket.send(JSON.stringify({ id, method, params }));
    });
}
