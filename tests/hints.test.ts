import { describe, it, expect, vi } from 'vitest';
import type { ListedTool } from '@chrischall/mcp-utils/test';

// No network: the hints are read off tools/list, never by calling a tool.
vi.mock('../src/client.js', () => ({ client: { page: vi.fn(), healthcheck: vi.fn() } }));

const { expectMintHintContract, listRegisteredTools, mintHintReport } = await import('@chrischall/mcp-utils/test');
const { registerSearchTools } = await import('../src/tools/search.js');
const { registerSchoolTools } = await import('../src/tools/school.js');
const { registerTeamTools } = await import('../src/tools/team.js');
const { registerScheduleTools } = await import('../src/tools/schedule.js');
const { registerRosterTools } = await import('../src/tools/roster.js');
const { registerStatsTools } = await import('../src/tools/stats.js');
const { registerAthleteTools } = await import('../src/tools/athlete.js');
const { registerRankingsTools } = await import('../src/tools/rankings.js');
const { registerStandingsTools } = await import('../src/tools/standings.js');
const { registerStatLeaderTools } = await import('../src/tools/statleaders.js');
const { registerUtilityTools } = await import('../src/tools/utilities.js');

/**
 * Context-group hints (`_meta.mint`, the mcp-host context-groups contract),
 * asserted against the served tool list — what a host actually sees. The
 * shared kit checks the contract's rules; the intent table below is this
 * repo's decision.
 */
const served = (): Promise<ListedTool[]> =>
  listRegisteredTools([
    registerSearchTools, registerSchoolTools, registerTeamTools, registerScheduleTools,
    registerRosterTools, registerStatsTools, registerAthleteTools, registerRankingsTools,
    registerStandingsTools, registerStatLeaderTools, registerUtilityTools,
  ]);

/** The intent every tool declares — this table is the assertion, so a new tool cannot skip the decision. */
const EXPECTED_BY_INTENT: Record<string, string[]> = {
  lookup: [
    'maxpreps_search',
    'maxpreps_get_school',
    'maxpreps_list_teams',
    'maxpreps_get_team',
    'maxpreps_get_schedule',
    'maxpreps_get_roster',
    'maxpreps_get_stat_leaders',
    'maxpreps_get_athlete',
    'maxpreps_get_rankings',
    'maxpreps_get_team_rankings',
    'maxpreps_get_standings',
    'maxpreps_list_stat_categories',
    'maxpreps_get_stat_leaderboard',
    'maxpreps_get_page',
  ].sort(),
};

const mintOf = (t: ListedTool | undefined) => t?._meta?.mint as { aliases?: string[]; canonical?: true; subject?: string } | undefined;

describe('_meta.mint hints on tools/list', () => {
  it('every hint meets the host contract, in the school domain', async () => {
    expectMintHintContract(await served(), { prefix: 'maxpreps', domain: 'school' });
  });

  it('every tool but the healthcheck declares the intent in the table', async () => {
    const { byIntent } = mintHintReport(await served(), { prefix: 'maxpreps' });
    const sorted = Object.fromEntries(Object.entries(byIntent).map(([k, v]) => [k, [...v].sort()]));
    expect(sorted).toEqual(EXPECTED_BY_INTENT);
  });

  it('leaves the healthcheck unhinted', async () => {
    const health = (await served()).find((t) => t.name === 'maxpreps_healthcheck');
    expect(health).toBeDefined();
    expect(mintOf(health)).toBeUndefined();
  });

  it('declares no canonical read and no subject: every read needs a school/team path, and there is no account to list subjects from', async () => {
    const tools = await served();
    expect(tools.filter((t) => mintOf(t)?.canonical).map((t) => t.name)).toEqual([]);
    expect(tools.filter((t) => mintOf(t)?.subject).map((t) => t.name)).toEqual([]);
  });

  it('carries the words a person says about games and teams', async () => {
    const tools = await served();
    const aliases = (name: string) => mintOf(tools.find((t) => t.name === name))?.aliases ?? [];
    expect(aliases('maxpreps_get_schedule')).toEqual(expect.arrayContaining(['game', 'score']));
    expect(aliases('maxpreps_get_roster')).toEqual(expect.arrayContaining(['players']));
    expect(aliases('maxpreps_get_rankings')).toEqual(expect.arrayContaining(['ranked']));
  });
});
