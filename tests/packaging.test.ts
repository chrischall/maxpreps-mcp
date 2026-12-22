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
  // Denied by name, never approved by version: a pinned approval
  // (`esbuild@0.28.2`) stops matching at the next Dependabot bump. esbuild ships
  // its binary as a platform package, so it needs no postinstall.
  it('denies, by name, every locked package that has an install script', () => {
    const pkg = readJson<{ allowScripts?: Record<string, boolean> }>('package.json');
    const lock = readJson<{ packages: Record<string, { hasInstallScript?: boolean }> }>('package-lock.json');
    const scripted = Object.entries(lock.packages)
      .filter(([path, entry]) => path !== '' && entry.hasInstallScript)
      .map(([path]) => path.split('node_modules/').pop() as string);
    const denied = Object.fromEntries(scripted.map((name) => [name, false]));
    expect(pkg.allowScripts).toEqual(denied);
  });
});
