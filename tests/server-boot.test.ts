import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { defineServerBootSuite, stdioHandshake } from '@chrischall/mcp-utils/test';

const root = join(import.meta.dirname, '..');

// Boots the npm bin from the package root and the .mcpb bundle from a directory
// with no node_modules — the only place the shipped artifacts actually run.
defineServerBootSuite({
  root,
  // A floor, not the exact count: PR CI tests the branch merged with main.
  minTools: 15,
  mustInclude: ['maxpreps_healthcheck'],
});

describe('server boot (no network)', () => {
  it('boots without contacting MaxPreps', async () => {
    // No credentials exist, but the server must also not do network I/O at
    // startup — a host's install-time probe has to answer instantly.
    const { stderr } = await stdioHandshake(join(root, 'dist', 'index.js'), { cwd: root });
    expect(stderr).not.toMatch(/unreachable|ENOTFOUND|fetch failed/i);
  }, 40_000);
});
