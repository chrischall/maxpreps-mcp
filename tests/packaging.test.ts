import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  checkManifestRoster,
  checkManifestSchema,
  checkPackaging,
  checkReleaseFiles,
  listBundleTools,
} from '@chrischall/mcp-utils/test';

const root = join(import.meta.dirname, '..');
const readJson = <T>(p: string): T => JSON.parse(readFileSync(join(root, p), 'utf8')) as T;

describe('packaging (shared fleet checks)', () => {
  // npm files, plugin.json `mcpServers` (never the ignored `mcp` key), .mcp.json
  // launching the published package rather than the gitignored dist/, and
  // server.json's schema, identifier and 100-char description.
  it('package.json, plugin, .mcp.json and server.json are publishable', () => {
    expect(checkPackaging({ root })).toEqual([]);
  });

  it('manifest.json is on the current MCPB schema', () => {
    expect(checkManifestSchema(readJson('manifest.json'))).toEqual([]);
  });

  it('manifest.json lists exactly the tools the bundle serves', async () => {
    const tools = await listBundleTools({ root });
    expect(checkManifestRoster({ root, registered: tools })).toEqual([]);
  }, 60_000);

  it('release-please bumps every version-bearing file', () => {
    expect(checkReleaseFiles({ root })).toEqual([]);
  });
});

describe('allowScripts', () => {
  // An approval for a version the lock does not install vets nothing — and a
  // strict allow-scripts run would skip the installed package's postinstall.
  it('approves exactly the versions the lockfile installs', () => {
    const pkg = readJson<{ allowScripts?: Record<string, boolean> }>('package.json');
    const lock = readJson<{ packages: Record<string, { version?: string }> }>('package-lock.json');
    const stale = Object.keys(pkg.allowScripts ?? {}).filter((key) => {
      const at = key.lastIndexOf('@');
      const name = key.slice(0, at);
      return lock.packages[`node_modules/${name}`]?.version !== key.slice(at + 1);
    });
    expect(stale).toEqual([]);
  });
});
