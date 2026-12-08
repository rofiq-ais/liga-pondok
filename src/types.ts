export interface Pondok {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  createdAt?: string;
}

export interface PondokSummary extends Pondok {
  teamCount: number;
  matchCount: number;
}

export interface AuthUser {
  userId: string;
  username: string;
  pondokId: string | null;
  slug: string | null;
  pondokName: string | null;
  role: 'superadmin' | 'admin_pondok';
}

export interface Team {
  id: string;
  pondokId?: string;
  name: string;
  code: string;
  color: string;
  logoText: string;
  members?: string;
  sortOrder?: number;
}

export interface MatchEvent {
  id: string;
  minute: number;
  type: 'goal';
  playerId: string;
  playerName: string;
  teamId: string;
}

export interface Match {
  id: string;
  pondokId?: string;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  matchDate: string;
  status: 'upcoming' | 'finished';
  homeScore?: number;
  awayScore?: number;
  sortOrder?: number;
  createdAt?: string;
  events?: MatchEvent[];
}

export interface EditionInfo {
  round: number;
  title: string;
  dateLabel: string;
}

export interface StandingRow {
  teamId: string;
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  formByRound: { round: number; results: ('W' | 'D' | 'L')[] }[];
}

export interface TopScorerRow {
  key: string;
  name: string;
  teamId: string;
  teamName: string;
  teamColor: string;
  teamLogoText: string;
  goals: number;
}

export const TEAM_COLOR_OPTIONS: { value: string; label: string }[] = [
  { value: 'bg-emerald-600', label: 'Emerald' },
  { value: 'bg-blue-600', label: 'Biru' },
  { value: 'bg-amber-600', label: 'Kuning' },
  { value: 'bg-rose-600', label: 'Merah' },
  { value: 'bg-indigo-600', label: 'Indigo' },
  { value: 'bg-purple-600', label: 'Ungu' },
  { value: 'bg-cyan-600', label: 'Cyan' },
  { value: 'bg-teal-600', label: 'Teal' },
  { value: 'bg-orange-600', label: 'Oranye' },
  { value: 'bg-pink-600', label: 'Pink' },
  { value: 'bg-sky-600', label: 'Langit' },
  { value: 'bg-lime-600', label: 'Lime' },
];
