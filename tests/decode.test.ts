import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deserializeObject,
  deserializeArray,
  decodeRoster,
  decodeSchedule,
  decodeHomeAway,
  ROSTER_KEYS,
  ROSTER_KEYS_LEGACY,
  CONTEST_KEYS,
  TEAM_KEYS,
} from '../src/decode.js';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const load = (f: string) => JSON.parse(readFileSync(join(FIXTURES, f), 'utf8')).pageProps;

const mpRoster = load('roster-myers-park-fb-25-26.json');
const mpSchedule = load('schedule-myers-park-fb-25-26.json');
const mdSchedule = load('schedule-mater-dei-bb-25-26.json');

describe('deserializeObject', () => {
  it('maps a positional row onto its key list', () => {
    expect(deserializeObject(['a', 'b', 'c'], [1, 2, 3])).toEqual({ a: 1, b: 2, c: 3 });
  });

  it('lets a later duplicate key win, exactly as the site does', () => {
    // The site's TEAM_KEYS repeats `teamId`; its own deserializer assigns in
    // order, so the last occurrence is the surviving value.
    expect(deserializeObject(['id', 'id'], ['first', 'second'])).toEqual({ id: 'second' });
  });

  it('fills missing trailing fields with undefined rather than truncating', () => {
    expect(deserializeObject(['a', 'b'], [1])).toEqual({ a: 1, b: undefined });
  });

  it('passes through null and already-hydrated objects', () => {
    expect(deserializeObject(['a'], null)).toBeNull();
    const obj = { a: 1 };
    expect(deserializeObject(['a'], obj)).toBe(obj);
  });

  it('returns [] for a non-array input to deserializeArray', () => {
    expect(deserializeArray(['a'], undefined)).toEqual([]);
  });
});

describe('key lists match the site bundle', () => {
  it('has the expected field counts', () => {
    expect(ROSTER_KEYS).toHaveLength(38);
    expect(ROSTER_KEYS_LEGACY).toHaveLength(37);
    expect(CONTEST_KEYS).toHaveLength(41);
    expect(TEAM_KEYS).toHaveLength(32);
  });

  it('matches the arity of real payload rows', () => {
    expect(mpRoster.athleteData[0]).toHaveLength(ROSTER_KEYS_LEGACY.length);
    expect(mpSchedule.contests[0]).toHaveLength(CONTEST_KEYS.length);
    const contest = deserializeObject(CONTEST_KEYS, mpSchedule.contests[0]) as Record<string, unknown>;
    expect(contest.currentTeam).toHaveLength(TEAM_KEYS.length);
  });
});

describe('decodeRoster', () => {
  it('drops soft-deleted rows by default, matching what the site renders', () => {
    // The live page rendered exactly 63 of these 87 rows when captured.
    expect(mpRoster.athleteData).toHaveLength(87);
    expect(decodeRoster(mpRoster)).toHaveLength(63);
    expect(decodeRoster(mpRoster, { includeDeleted: true })).toHaveLength(87);
  });

  it('decodes a known player exactly as the page displays them', () => {
    const chaz = decodeRoster(mpRoster).find((p) => p.name === 'Chaz Portis');
    expect(chaz).toMatchObject({
      jersey: '1',
      firstName: 'Chaz',
      lastName: 'Portis',
      classYear: 12,
      classYearLabel: 'Sr.',
      positions: 'WR',
      height: `5'10"`,
      weight: 150,
    });
  });

  it('sorts by jersey number, not lexically', () => {
    const jerseys = decodeRoster(mpRoster).map((p) => Number(p.jersey));
    expect(jerseys).toEqual([...jerseys].sort((a, b) => a - b));
  });

  // #0 is a real jersey (common in basketball). Number('0') is falsy, so a
  // `|| MAX` fallback used to sort it after every numbered player.
  it('sorts an active #0 first and blank jerseys last', () => {
    const J = ROSTER_KEYS.indexOf('jersey');
    const D = ROSTER_KEYS.indexOf('isDeleted');
    const F = ROSTER_KEYS.indexOf('firstName');
    const row = (first: string, jersey: string | null) => {
      const r = [...mpRoster.athleteData[0]];
      r[F] = first;
      r[J] = jersey;
      r[D] = false;
      return r;
    };
    const props = {
      athleteData: [row('Seven', '7'), row('Blank', ''), row('Zero', '0'), row('None', null), row('DoubleZero', '00'), row('Two', '2')],
    };
    expect(decodeRoster(props).map((p) => p.firstName)).toEqual(['Zero', 'DoubleZero', 'Two', 'Seven', 'Blank', 'None']);
  });

  it('leaves height null when the school published no measurements', () => {
    const all = decodeRoster(mpRoster, { includeDeleted: true });
    const unmeasured = all.find((p) => p.heightFeet === null);
    expect(unmeasured?.height).toBeNull();
  });
});

describe('decodeSchedule', () => {
  it('drops soft-deleted contests by default', () => {
    expect(mpSchedule.contests).toHaveLength(14);
    expect(decodeSchedule(mpSchedule)).toHaveLength(12);
    expect(decodeSchedule(mpSchedule, { includeDeleted: true })).toHaveLength(14);
  });

  it('orients scores as team-vs-opponent, not winner-first', () => {
    const loss = decodeSchedule(mpSchedule).find((g) => g.opponent?.startsWith('Mallard Creek'));
    // The site renders this as "L 20-13" (winner first); ours must not.
    expect(loss).toMatchObject({ result: 'L', teamScore: 13, opponentScore: 20 });
    expect(loss?.resultString).toBe('L 20-13');
  });

  it('maps homeAwayType 0/1 to home/away', () => {
    const games = decodeSchedule(mpSchedule);
    expect(games.find((g) => g.opponent?.startsWith('Jay M. Robinson'))?.homeAway).toBe('away');
    expect(games.find((g) => g.opponent?.startsWith('Providence'))?.homeAway).toBe('home');
  });

  // MaxPreps uses homeAwayType 2 for neutral-site games (tournaments, showcases).
  // Collapsing them to 'away' badly inflated road-game counts.
  it('maps homeAwayType 2 to neutral', () => {
    const games = decodeSchedule(mdSchedule, { includeDeleted: true });
    const showcase = games.find((g) => g.date?.startsWith('2025-11-22'));
    expect(showcase?.homeAway).toBe('neutral');
    const counts = games.reduce<Record<string, number>>((acc, g) => {
      acc[g.homeAway] = (acc[g.homeAway] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ neutral: 27, away: 14, home: 13 });
  });

  it.each([
    [0, 'home'],
    [1, 'away'],
    [2, 'neutral'],
    [3, 'unknown'],
    [null, 'unknown'],
    ['0', 'unknown'],
  ])("decodeHomeAway(%j) is '%s'", (raw, expected) => {
    expect(decodeHomeAway(raw)).toBe(expected);
  });

  // The strongest guard against a silently-shifted key map: totals derived from
  // the decoded per-game scores must equal the site's own season standings.
  it.each([
    ['Myers Park football 25-26', () => mpSchedule, { w: 9, l: 3, pf: 412, pa: 141 }],
    ['Mater Dei basketball 25-26', () => mdSchedule, { w: 22, l: 16, pf: 2874, pa: 2592 }],
  ])('reproduces the published season totals for %s', (_label, get, expected) => {
    const games = decodeSchedule(get());
    const played = games.filter((g) => g.hasResult);
    expect({
      w: played.filter((g) => g.result === 'W').length,
      l: played.filter((g) => g.result === 'L').length,
      pf: played.reduce((n, g) => n + (g.teamScore ?? 0), 0),
      pa: played.reduce((n, g) => n + (g.opponentScore ?? 0), 0),
    }).toEqual(expected);
  });

  it('returns [] when the payload has no contests array', () => {
    expect(decodeSchedule({})).toEqual([]);
  });
});

describe('roster key-list width', () => {
  const row = (keys: readonly string[], over: Record<string, unknown>) =>
    keys.map((k) => (k in over ? over[k] : null));
  const base = {
    athleteId: 'a1', firstName: 'Ivan', lastName: 'Gutierrez', classYear: 10, jersey: '1',
    isDeleted: false, hasStats: false, isCaptain: false, careerProfileId: 'c1',
    canonicalUrl: 'https://www.maxpreps.com/x/athletes/ivan/',
  };

  it('decodes a 38-field row (isClaimed present) without shifting later fields', () => {
    const r = row(ROSTER_KEYS, { ...base, isClaimed: true, createdOn: '2026-12-01T08:21:35' });
    const [p] = decodeRoster({ athleteData: [r] });
    expect(p.canonicalUrl).toBe('https://www.maxpreps.com/x/athletes/ivan/');
    expect(p.careerProfileId).toBe('c1');
    expect(p.name).toBe('Ivan Gutierrez');
  });

  it('still decodes the legacy 37-field row', () => {
    const r = row(ROSTER_KEYS_LEGACY, base);
    expect(decodeRoster({ athleteData: [r] })[0].canonicalUrl).toBe(base.canonicalUrl);
  });

  it('refuses an unrecognised row width instead of mislabelling', () => {
    const r = [...row(ROSTER_KEYS, base), 'extra'];
    expect(() => decodeRoster({ athleteData: [r] })).toThrow(/39 fields/);
  });
});

describe('schedule key-list width', () => {
  const team = (keys: readonly string[], over: Record<string, unknown> = {}) =>
    keys.map((k) => (k in over ? over[k] : null));
  const contest = (cw: number = CONTEST_KEYS.length, tw: number = TEAM_KEYS.length) => {
    const mine = team(TEAM_KEYS, { formattedName: 'Us', score: 50, homeAwayType: 0 }).slice(0, tw);
    while (mine.length < tw) mine.push(null);
    const theirs = team(TEAM_KEYS, { formattedName: 'Them', score: 40 }).slice(0, tw);
    while (theirs.length < tw) theirs.push(null);
    const row = CONTEST_KEYS.map((k) =>
      k === 'currentTeam' ? mine : k === 'opponentTeam' ? theirs : k === 'date' ? '2026-12-01T19:00:00' : null,
    );
    return row.slice(0, cw).concat(Array(Math.max(0, cw - row.length)).fill(null));
  };

  it('decodes a correctly sized schedule', () => {
    const [g] = decodeSchedule({ contests: [contest()] }, { includeDeleted: true });
    expect(g.opponent).toBe('Them');
    expect(g.teamScore).toBe(50);
    expect(g.opponentScore).toBe(40);
  });

  it('refuses a contest row of unexpected width', () => {
    expect(() => decodeSchedule({ contests: [contest(CONTEST_KEYS.length + 1)] })).toThrow(/contest rows now have 42/);
  });

  it('refuses a team row of unexpected width', () => {
    expect(() => decodeSchedule({ contests: [contest(CONTEST_KEYS.length, TEAM_KEYS.length + 1)] })).toThrow(
      /contest team rows now have 33/,
    );
  });

  it('passes an empty or already-hydrated payload through', () => {
    expect(decodeSchedule({ contests: [] })).toEqual([]);
    expect(decodeSchedule({})).toEqual([]);
  });
});
