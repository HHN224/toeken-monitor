import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DockPreferencesSchema, type DockPreferences } from '../shared/dock';

export class DockPreferenceStore {
  private readonly path: string;

  constructor(directory: string) {
    this.path = join(directory, 'edge-dock.json');
  }

  load(): DockPreferences {
    try {
      return DockPreferencesSchema.parse(JSON.parse(readFileSync(this.path, 'utf8')));
    } catch {
      return DockPreferencesSchema.parse({});
    }
  }

  save(prefs: DockPreferences): void {
    try {
      const temporary = this.path + '.tmp';
      writeFileSync(temporary, JSON.stringify(DockPreferencesSchema.parse(prefs)), 'utf8');
      renameSync(temporary, this.path);
    } catch {
      // Read-only profiles can still use the in-memory settings for this session.
    }
  }
}
