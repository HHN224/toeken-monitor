import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const executable = process.argv[2];
if (!executable) throw new Error('Pass the packaged executable path as the first argument.');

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
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  const response = await send('Runtime.evaluate', {
    expression: `({
      readyState: document.readyState,
      title: document.title,
      text: document.body?.innerText ?? '',
      rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
      scripts: [...document.scripts].map((script) => script.src)
    })`,
    returnByValue: true,
  });
  const state = response.result.result.value;
  const processOutput = output.join('').slice(-12_000);
  const startupError = /Unable to load preload|Uncaught |Error occurred in handler/.test(
    processOutput,
  );
  const passed =
    /personal usage monitor/i.test(state.text) && state.rootChildren > 0 && !startupError;
  console.log(JSON.stringify({ passed, state, processOutput }, null, 2));
  if (!passed) process.exitCode = 1;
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
      const page = targets.find((target) => target.type === 'page');
      if (page) return page;
    } catch {
      // The debugging endpoint is not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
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
