import type { Team, Match, StandingRow, TopScorerRow } from './types.ts';

function pushRoundForm(
  row: StandingRow,
  round: number,
  result: 'W' | 'D' | 'L'
) {
  row.form.push(result);
  let entry = row.formByRound.find((item) => item.round === round);
  if (!entry) {
    entry = { round, results: [] };
    row.formByRound.push(entry);
  }
  entry.results.push(result);
}

export interface PointRules {
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
}

export function sortMatchesChronologically(matches: Match[]): Match[] {
  return [...matches].sort((a, b) => {
    if (a.round !== b.round) return a.round - b.round;
    const orderA = a.sortOrder ?? 0;
    const orderB = b.sortOrder ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    const createdA = a.createdAt ?? '';
    const createdB = b.createdAt ?? '';
    if (createdA !== createdB) return createdA.localeCompare(createdB);
    return a.id.localeCompare(b.id);
  });
}

export function calculateStandings(
  teams: Team[],
  matches: Match[],
  rules: PointRules = { pointsWin: 3, pointsDraw: 1, pointsLoss: 0 }
): StandingRow[] {
  const standingsMap = new Map<string, StandingRow>();

  teams.forEach((team) => {
    standingsMap.set(team.id, {
      teamId: team.id,
      team,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
      form: [],
      formByRound: [],
    });
  });

  const sortedMatches = sortMatchesChronologically(matches);

  sortedMatches.forEach((match) => {
    if (
      match.status !== 'finished' ||
      match.homeScore === undefined ||
      match.awayScore === undefined
    ) {
      return;
    }

    const home = standingsMap.get(match.homeTeamId);
    const away = standingsMap.get(match.awayTeamId);

    if (!home || !away) return;

    home.played += 1;
    away.played += 1;
    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.won += 1;
      home.points += rules.pointsWin;
      pushRoundForm(home, match.round, 'W');

      away.lost += 1;
      away.points += rules.pointsLoss;
      pushRoundForm(away, match.round, 'L');
    } else if (match.homeScore < match.awayScore) {
      away.won += 1;
      away.points += rules.pointsWin;
      pushRoundForm(away, match.round, 'W');

      home.lost += 1;
      home.points += rules.pointsLoss;
      pushRoundForm(home, match.round, 'L');
    } else {
      home.drawn += 1;
      home.points += rules.pointsDraw;
      pushRoundForm(home, match.round, 'D');

      away.drawn += 1;
      away.points += rules.pointsDraw;
      pushRoundForm(away, match.round, 'D');
    }

    home.goalDiff = home.goalsFor - home.goalsAgainst;
    away.goalDiff = away.goalsFor - away.goalsAgainst;
  });

  const standings = Array.from(standingsMap.values());
  standings.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.team.name.localeCompare(b.team.name);
  });

  return standings;
}

export function calculateTopScorers(
  matches: Match[],
  teams: Team[],
  roundFilter: 'all' | number = 'all'
): TopScorerRow[] {
  const scores = new Map<string, TopScorerRow>();

  matches.forEach((m) => {
    if (roundFilter !== 'all' && m.round !== roundFilter) return;
    m.events?.forEach((e) => {
      if (e.type !== 'goal') return;
      const trimmedName = e.playerName.trim();
      if (!trimmedName) return;
      const key = `${e.teamId}::${trimmedName.toLowerCase()}`;
      const existing = scores.get(key);
      if (existing) {
        existing.goals += 1;
        return;
      }
      const team = teams.find((t) => t.id === e.teamId);
      scores.set(key, {
        key,
        name: trimmedName,
        teamId: e.teamId,
        teamName: team ? team.name : 'Tim Tidak Diketahui',
        teamColor: team ? team.color : 'bg-slate-600',
        teamLogoText: team ? team.logoText : '?',
        goals: 1,
      });
    });
  });

  return Array.from(scores.values()).sort((a, b) => {
    if (b.goals !== a.goals) return b.goals - a.goals;
    return a.name.localeCompare(b.name);
  });
}

export function getMemberList(membersStr?: string): string[] {
  if (!membersStr) return [];
  return membersStr
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function slugifyPondok(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}
