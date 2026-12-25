import { homedir } from 'node:os';

function portablePath(path: string): string {
  return path.replaceAll('\\', '/').replace(/^\/\/\?\/(?=[a-z]:\/)/i, '');
}

// A log entry must not direct git -C to a network share or a device.
export function isLocalWorkspace(path: string): boolean {
  return /^(?:[a-z]:\/|\/(?!\/))/i.test(portablePath(path)) && !/[\r\n\0]/.test(path);
}

export function displayPath(path: string, home = homedir()): string {
  const value = portablePath(path);
  if (value.startsWith('//')) return '[network path]';
  const prefix = portablePath(home).replace(/\/+$/, '');
  const head = value.slice(0, prefix.length);
  if (
    prefix &&
    head.toLowerCase() === prefix.toLowerCase() &&
    (value.length === prefix.length || value[prefix.length] === '/')
  ) {
    return '~' + value.slice(prefix.length);
  }
  // Also protect imported profiles from other machines and WSL sessions.
  return value.replace(/^(?:(?:[a-z]:|\/mnt\/[a-z])?\/Users|\/home)\/[^/]+(?=\/|$)/i, '~');
}

export function modelLabel(value: string | null): string | null {
  if (value === null || value.length > 256 || /[\r\n\0\\]|:\/\/|^[a-z]:\/|^\//i.test(value.trim()))
    return null;
  return value;
}

export function projectLabel(name: string): string {
  return /[?#@\\/\r\n\0]/.test(name) ? 'Private project' : name;
}
