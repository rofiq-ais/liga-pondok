import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { MiddlewareHandler } from 'hono';
import {
  clearAuthCookie,
  createAuthToken,
  getAuthTokenFromCookie,
  hashPassword,
  setAuthCookie,
  verifyAuthToken,
  verifyPassword,
  type AuthTokenPayload,
} from './auth.ts';

type Bindings = {
  DB: D1Database;
  ASSETS?: Fetcher;
  JWT_SECRET: string;
};

interface PondokRow {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  points_win: number;
  points_draw: number;
  points_loss: number;
  created_at: string;
}

interface UserRow {
  id: string;
  pondok_id: string | null;
  username: string;
  password_hash: string;
  role: 'superadmin' | 'admin_pondok';
  created_at: string;
}

interface TeamRow {
  id: string;
  pondok_id: string;
  name: string;
  code: string;
  color: string;
  logo_text: string;
  members: string;
  sort_order: number;
}

interface EditionRow {
  pondok_id: string;
  round: number;
  title: string;
  date_label: string;
}

interface MatchRow {
  id: string;
  pondok_id: string;
  round: number;
  home_team_id: string;
  away_team_id: string;
  match_date: string;
  status: 'upcoming' | 'finished';
  home_score: number;
  away_score: number;
  sort_order: number;
  created_at: string;
}

interface MatchGoalRow {
  id: string;
  pondok_id: string;
  match_id: string;
  team_id: string;
  player_name: string;
}

type Variables = {
  authUser: AuthTokenPayload;
  pondok: PondokRow;
};

const RESERVED_SLUGS = new Set([
  'api',
  'login',
  'register',
  'admin',
  'assets',
  'favicon.svg',
  'manifest.webmanifest',
]);

const ALLOWED_TEAM_COLORS = new Set([
  'bg-emerald-600',
  'bg-blue-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-cyan-600',
  'bg-teal-600',
  'bg-orange-600',
  'bg-pink-600',
  'bg-sky-600',
  'bg-lime-600',
]);

const DEFAULT_TEAM_COLORS = [
  'bg-emerald-600',
  'bg-blue-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-cyan-600',
  'bg-teal-600',
];

function createId(prefix: string): string {
  const uuid = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `${prefix}_${uuid}`;
}

function getJwtSecret(env: Bindings): string {
  if (!env.JWT_SECRET || env.JWT_SECRET.trim().length < 16) {
    throw new Error('JWT_SECRET belum dikonfigurasi pada environment');
  }
  return env.JWT_SECRET;
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function isValidSlug(slug: string): boolean {
  return (
    slug.length >= 3 &&
    slug.length <= 50 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    !RESERVED_SLUGS.has(slug)
  );
}

function generateRoundRobinPairs(teamIds: string[]): [string, string][] {
  if (teamIds.length < 2) return [];
  const list = [...teamIds];
  const hasBye = list.length % 2 === 1;
  if (hasBye) {
    list.push('__BYE__');
  }
  const n = list.length;
  const totalRounds = n - 1;
  const pairs: [string, string][] = [];

  const fixed = list[0];
  let rotating = list.slice(1);

  for (let roundIdx = 0; roundIdx < totalRounds; roundIdx++) {
    const current = [fixed, ...rotating];
    for (let i = 0; i < n / 2; i++) {
      const a = current[i];
      const b = current[n - 1 - i];
      if (a !== '__BYE__' && b !== '__BYE__') {
        if (roundIdx % 2 === 1 && i === 0) {
          pairs.push([b, a]);
        } else {
          pairs.push([a, b]);
        }
      }
    }
    const last = rotating.pop();
    if (last !== undefined) {
      rotating = [last, ...rotating];
    }
  }
  return pairs;
}

function mapPondok(p: PondokRow) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    subtitle: p.subtitle || '',
    pointsWin: p.points_win,
    pointsDraw: p.points_draw,
    pointsLoss: p.points_loss,
    createdAt: p.created_at,
  };
}

export function createApp() {
  const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

  app.use('/api/*', cors({
    origin: (origin) => origin || '*',
    credentials: true,
  }));

  const requirePondokAdmin: MiddlewareHandler<{ Bindings: Bindings; Variables: Variables }> = async (
    c,
    next
  ) => {
    const token = getAuthTokenFromCookie(c);
    if (!token) {
      return c.json({ success: false, error: 'Silakan login sebagai admin terlebih dahulu' }, 401);
    }

    let secret: string;
    try {
      secret = getJwtSecret(c.env);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Server configuration error';
      return c.json({ success: false, error: msg }, 500);
    }

    const payload = await verifyAuthToken(token, secret);
    if (!payload) {
      return c.json({ success: false, error: 'Sesi login tidak valid atau telah berakhir' }, 401);
    }

    const slug = c.req.param('slug');
    const pondok = await c.env.DB.prepare('SELECT * FROM pondoks WHERE slug = ?')
      .bind(slug)
      .first<PondokRow>();

    if (!pondok) {
      return c.json({ success: false, error: 'Pondok tidak ditemukan' }, 404);
    }

    if (payload.role !== 'superadmin' && payload.pondokId !== pondok.id) {
      return c.json(
        { success: false, error: 'Anda tidak memiliki izin untuk mengelola pondok ini' },
        403
      );
    }

    c.set('authUser', payload);
    c.set('pondok', pondok);
    await next();
  };

  app.post('/api/auth/register-pondok', async (c) => {
    try {
      const body = await c.req.json();
      const pondokName = typeof body.pondokName === 'string' ? body.pondokName.trim() : '';
      const rawSlug = typeof body.slug === 'string' ? body.slug : pondokName;
      const slug = normalizeSlug(rawSlug);
      const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const initialTeamsCountRaw = Number(body.initialTeamsCount ?? 0);
      const initialTeamsCount = Number.isInteger(initialTeamsCountRaw)
        ? Math.max(0, Math.min(16, initialTeamsCountRaw))
        : 0;

      if (pondokName.length < 3 || pondokName.length > 80) {
        return c.json({ success: false, error: 'Nama pondok harus 3-80 karakter' }, 400);
      }
      if (!isValidSlug(slug)) {
        return c.json(
          {
            success: false,
            error: 'Slug tidak valid (gunakan 3-50 huruf kecil, angka, atau tanda hubung -)',
          },
          400
        );
      }
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        return c.json(
          {
            success: false,
            error: 'Username admin harus 3-32 karakter (huruf kecil, angka, titik, _ atau -)',
          },
          400
        );
      }
      if (password.length < 6) {
        return c.json({ success: false, error: 'Password minimal 6 karakter' }, 400);
      }

      const existingSlug = await c.env.DB.prepare('SELECT id FROM pondoks WHERE slug = ?')
        .bind(slug)
        .first<{ id: string }>();
      if (existingSlug) {
        return c.json({ success: false, error: 'Slug URL pondok sudah digunakan' }, 409);
      }

      const existingUser = await c.env.DB.prepare('SELECT id FROM users WHERE username = ?')
        .bind(username)
        .first<{ id: string }>();
      if (existingUser) {
        return c.json({ success: false, error: 'Username admin sudah terdaftar' }, 409);
      }

      const pondokId = createId('pnd');
      const userId = createId('usr');
      const passwordHash = await hashPassword(password);
      const defaultSubtitle = subtitle || 'Kompetisi Santri • ±5 Menit/Laga';

      const statements: D1PreparedStatement[] = [
        c.env.DB.prepare(
          `INSERT INTO pondoks (id, slug, name, subtitle, points_win, points_draw, points_loss)
           VALUES (?, ?, ?, ?, 3, 1, 0)`
        ).bind(pondokId, slug, pondokName, defaultSubtitle),
        c.env.DB.prepare(
          `INSERT INTO users (id, pondok_id, username, password_hash, role)
           VALUES (?, ?, ?, ?, 'admin_pondok')`
        ).bind(userId, pondokId, username, passwordHash),
      ];

      for (let i = 0; i < initialTeamsCount; i++) {
        const letter = String.fromCharCode(65 + i);
        const teamId = createId('tm');
        const color = DEFAULT_TEAM_COLORS[i % DEFAULT_TEAM_COLORS.length];
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO teams (id, pondok_id, name, code, color, logo_text, members, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, '', ?)`
          ).bind(teamId, pondokId, `Grup ${letter}`, `GRP-${letter}`, color, letter, i + 1)
        );
      }

      await c.env.DB.batch(statements);

      const secret = getJwtSecret(c.env);
      const token = await createAuthToken(
        {
          userId,
          username,
          pondokId,
          slug,
          role: 'admin_pondok',
        },
        secret
      );
      setAuthCookie(c, token);

      const createdPondok = await c.env.DB.prepare('SELECT * FROM pondoks WHERE id = ?')
        .bind(pondokId)
        .first<PondokRow>();

      return c.json(
        {
          success: true,
          pondok: createdPondok ? mapPondok(createdPondok) : { id: pondokId, slug, name: pondokName },
          user: {
            userId,
            username,
            pondokId,
            slug,
            pondokName,
            role: 'admin_pondok' as const,
          },
        },
        201
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan pondok';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/auth/login', async (c) => {
    try {
      const body = await c.req.json();
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!username || !password) {
        return c.json({ success: false, error: 'Username dan password wajib diisi' }, 400);
      }

      const user = await c.env.DB.prepare('SELECT * FROM users WHERE username = ?')
        .bind(username)
        .first<UserRow>();

      if (!user) {
        return c.json({ success: false, error: 'Username atau password salah' }, 401);
      }

      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        return c.json({ success: false, error: 'Username atau password salah' }, 401);
      }

      let pondok: PondokRow | null = null;
      if (user.pondok_id) {
        pondok = await c.env.DB.prepare('SELECT * FROM pondoks WHERE id = ?')
          .bind(user.pondok_id)
          .first<PondokRow>();
      }

      const secret = getJwtSecret(c.env);
      const token = await createAuthToken(
        {
          userId: user.id,
          username: user.username,
          pondokId: user.pondok_id,
          slug: pondok ? pondok.slug : null,
          role: user.role,
        },
        secret
      );
      setAuthCookie(c, token);

      return c.json({
        success: true,
        user: {
          userId: user.id,
          username: user.username,
          pondokId: user.pondok_id,
          slug: pondok ? pondok.slug : null,
          pondokName: pondok ? pondok.name : null,
          role: user.role,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal login';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/auth/logout', (c) => {
    clearAuthCookie(c);
    return c.json({ success: true });
  });

  app.get('/api/auth/me', async (c) => {
    const token = getAuthTokenFromCookie(c);
    if (!token) {
      return c.json({ success: true, authenticated: false, user: null });
    }

    let secret: string;
    try {
      secret = getJwtSecret(c.env);
    } catch {
      return c.json({ success: true, authenticated: false, user: null });
    }

    const payload = await verifyAuthToken(token, secret);
    if (!payload) {
      return c.json({ success: true, authenticated: false, user: null });
    }

    const user = await c.env.DB.prepare('SELECT id, pondok_id, username, role FROM users WHERE id = ?')
      .bind(payload.userId)
      .first<Pick<UserRow, 'id' | 'pondok_id' | 'username' | 'role'>>();

    if (!user) {
      clearAuthCookie(c);
      return c.json({ success: true, authenticated: false, user: null });
    }

    let pondok: PondokRow | null = null;
    if (user.pondok_id) {
      pondok = await c.env.DB.prepare('SELECT * FROM pondoks WHERE id = ?')
        .bind(user.pondok_id)
        .first<PondokRow>();
    }

    return c.json({
      success: true,
      authenticated: true,
      user: {
        userId: user.id,
        username: user.username,
        pondokId: user.pondok_id,
        slug: pondok ? pondok.slug : null,
        pondokName: pondok ? pondok.name : null,
        role: user.role,
      },
    });
  });

  app.get('/api/pondoks', async (c) => {
    try {
      const result = await c.env.DB.prepare(
        `SELECT p.*,
          (SELECT COUNT(*) FROM teams t WHERE t.pondok_id = p.id) AS team_count,
          (SELECT COUNT(*) FROM matches m WHERE m.pondok_id = p.id) AS match_count
         FROM pondoks p
         ORDER BY p.created_at DESC, p.name ASC`
      ).all<PondokRow & { team_count: number; match_count: number }>();

      const pondoks = (result.results || []).map((p) => ({
        ...mapPondok(p),
        teamCount: Number(p.team_count || 0),
        matchCount: Number(p.match_count || 0),
      }));

      return c.json({ success: true, pondoks });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar pondok';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.get('/api/p/:slug/data', async (c) => {
    try {
      const slug = c.req.param('slug');
      const pondok = await c.env.DB.prepare('SELECT * FROM pondoks WHERE slug = ?')
        .bind(slug)
        .first<PondokRow>();

      if (!pondok) {
        return c.json({ success: false, error: 'Pondok tidak ditemukan' }, 404);
      }

      const [teamsResult, matchesResult, goalsResult, editionsResult] = await Promise.all([
        c.env.DB.prepare('SELECT * FROM teams WHERE pondok_id = ? ORDER BY sort_order ASC, id ASC')
          .bind(pondok.id)
          .all<TeamRow>(),
        c.env.DB.prepare(
          'SELECT * FROM matches WHERE pondok_id = ? ORDER BY round ASC, sort_order ASC, created_at ASC, id ASC'
        )
          .bind(pondok.id)
          .all<MatchRow>(),
        c.env.DB.prepare('SELECT * FROM match_goals WHERE pondok_id = ?')
          .bind(pondok.id)
          .all<MatchGoalRow>(),
        c.env.DB.prepare('SELECT * FROM editions WHERE pondok_id = ? ORDER BY round ASC')
          .bind(pondok.id)
          .all<EditionRow>(),
      ]);

      const goalsByMatch = new Map<string, MatchGoalRow[]>();
      for (const g of goalsResult.results || []) {
        const arr = goalsByMatch.get(g.match_id) || [];
        arr.push(g);
        goalsByMatch.set(g.match_id, arr);
      }

      const matches = (matchesResult.results || []).map((m) => {
        const matchGoals = goalsByMatch.get(m.id) || [];
        return {
          id: m.id,
          pondokId: m.pondok_id,
          round: m.round,
          homeTeamId: m.home_team_id,
          awayTeamId: m.away_team_id,
          matchDate: m.match_date,
          status: m.status,
          homeScore: m.home_score,
          awayScore: m.away_score,
          sortOrder: m.sort_order,
          createdAt: m.created_at,
          events: matchGoals.map((g) => ({
            id: g.id,
            minute: 1,
            type: 'goal' as const,
            playerId: g.id,
            playerName: g.player_name,
            teamId: g.team_id,
          })),
        };
      });

      const teams = (teamsResult.results || []).map((t) => ({
        id: t.id,
        pondokId: t.pondok_id,
        name: t.name,
        code: t.code,
        color: t.color,
        logoText: t.logo_text,
        members: t.members || '',
        sortOrder: t.sort_order,
      }));

      const editions = (editionsResult.results || []).map((e) => ({
        round: e.round,
        title: e.title || `Edisi ${e.round}`,
        dateLabel: e.date_label || '',
      }));

      return c.json({
        success: true,
        pondok: mapPondok(pondok),
        teams,
        matches,
        editions,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengambil data pondok';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.put('/api/p/:slug/settings', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const body = await c.req.json();
      const name = typeof body.name === 'string' ? body.name.trim() : pondok.name;
      const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : pondok.subtitle;
      const pointsWin = Number.isInteger(Number(body.pointsWin))
        ? Math.max(0, Number(body.pointsWin))
        : pondok.points_win;
      const pointsDraw = Number.isInteger(Number(body.pointsDraw))
        ? Math.max(0, Number(body.pointsDraw))
        : pondok.points_draw;
      const pointsLoss = Number.isInteger(Number(body.pointsLoss))
        ? Math.max(0, Number(body.pointsLoss))
        : pondok.points_loss;

      if (name.length < 3 || name.length > 80) {
        return c.json({ success: false, error: 'Nama liga pondok harus 3-80 karakter' }, 400);
      }

      await c.env.DB.prepare(
        `UPDATE pondoks
         SET name = ?, subtitle = ?, points_win = ?, points_draw = ?, points_loss = ?
         WHERE id = ?`
      )
        .bind(name, subtitle, pointsWin, pointsDraw, pointsLoss, pondok.id)
        .run();

      const updated = await c.env.DB.prepare('SELECT * FROM pondoks WHERE id = ?')
        .bind(pondok.id)
        .first<PondokRow>();

      return c.json({
        success: true,
        pondok: updated ? mapPondok(updated) : mapPondok(pondok),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui pengaturan';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/p/:slug/teams', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const body = await c.req.json();
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      const rawColor = typeof body.color === 'string' ? body.color.trim() : 'bg-emerald-600';
      const members = typeof body.members === 'string' ? body.members.trim() : '';

      if (!name || name.length > 50) {
        return c.json({ success: false, error: 'Nama tim wajib diisi (maksimal 50 karakter)' }, 400);
      }

      const color = ALLOWED_TEAM_COLORS.has(rawColor) ? rawColor : 'bg-emerald-600';
      const code = (rawCode || name.replace(/\s+/g, '').slice(0, 4)).slice(0, 8).toUpperCase();
      const logoText = name.slice(0, 2).toUpperCase();

      const maxOrderRow = await c.env.DB.prepare(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM teams WHERE pondok_id = ?'
      )
        .bind(pondok.id)
        .first<{ max_order: number }>();

      const sortOrder = Number(maxOrderRow?.max_order || 0) + 1;
      const teamId = createId('tm');

      await c.env.DB.prepare(
        `INSERT INTO teams (id, pondok_id, name, code, color, logo_text, members, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(teamId, pondok.id, name, code, color, logoText, members, sortOrder)
        .run();

      return c.json(
        {
          success: true,
          team: {
            id: teamId,
            pondokId: pondok.id,
            name,
            code,
            color,
            logoText,
            members,
            sortOrder,
          },
        },
        201
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menambah tim';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.put('/api/p/:slug/teams/:id', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const teamId = c.req.param('id');
      const body = await c.req.json();

      const existing = await c.env.DB.prepare('SELECT * FROM teams WHERE id = ? AND pondok_id = ?')
        .bind(teamId, pondok.id)
        .first<TeamRow>();

      if (!existing) {
        return c.json({ success: false, error: 'Tim tidak ditemukan' }, 404);
      }

      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
      const code =
        typeof body.code === 'string' && body.code.trim()
          ? body.code.trim().toUpperCase().slice(0, 8)
          : existing.code;
      const color =
        typeof body.color === 'string' && ALLOWED_TEAM_COLORS.has(body.color.trim())
          ? body.color.trim()
          : existing.color;
      const members = typeof body.members === 'string' ? body.members.trim() : existing.members;
      const logoText = name.slice(0, 2).toUpperCase();

      await c.env.DB.prepare(
        `UPDATE teams
         SET name = ?, code = ?, color = ?, logo_text = ?, members = ?
         WHERE id = ? AND pondok_id = ?`
      )
        .bind(name, code, color, logoText, members, teamId, pondok.id)
        .run();

      return c.json({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui tim';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.delete('/api/p/:slug/teams/:id', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const teamId = c.req.param('id');

      const existing = await c.env.DB.prepare('SELECT id FROM teams WHERE id = ? AND pondok_id = ?')
        .bind(teamId, pondok.id)
        .first<{ id: string }>();

      if (!existing) {
        return c.json({ success: false, error: 'Tim tidak ditemukan' }, 404);
      }

      const usedMatch = await c.env.DB.prepare(
        'SELECT id FROM matches WHERE pondok_id = ? AND (home_team_id = ? OR away_team_id = ?) LIMIT 1'
      )
        .bind(pondok.id, teamId, teamId)
        .first<{ id: string }>();

      if (usedMatch) {
        return c.json(
          {
            success: false,
            error:
              'Tim ini sudah memiliki pertandingan. Hapus pertandingan terkait atau edisinya terlebih dahulu.',
          },
          400
        );
      }

      await c.env.DB.prepare('DELETE FROM teams WHERE id = ? AND pondok_id = ?')
        .bind(teamId, pondok.id)
        .run();

      return c.json({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus tim';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/p/:slug/editions', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const body = await c.req.json();
      const roundNumber = Number(body.round);
      if (!Number.isInteger(roundNumber) || roundNumber < 1) {
        return c.json({ success: false, error: 'Nomor edisi tidak valid' }, 400);
      }

      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim()
          : `Edisi ${roundNumber}`;
      const dateLabel = typeof body.dateLabel === 'string' ? body.dateLabel.trim() : '';

      const teamsResult = await c.env.DB.prepare(
        'SELECT id FROM teams WHERE pondok_id = ? ORDER BY sort_order ASC, id ASC'
      )
        .bind(pondok.id)
        .all<{ id: string }>();

      const teamIds = (teamsResult.results || []).map((t) => t.id);
      if (teamIds.length < 2) {
        return c.json(
          { success: false, error: 'Minimal harus ada 2 tim untuk membuat jadwal edisi' },
          400
        );
      }

      const pairs = generateRoundRobinPairs(teamIds);

      const maxOrderRow = await c.env.DB.prepare(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM matches WHERE pondok_id = ? AND round = ?'
      )
        .bind(pondok.id, roundNumber)
        .first<{ max_order: number }>();
      const startOrder = Number(maxOrderRow?.max_order || 0);

      const statements: D1PreparedStatement[] = [
        c.env.DB.prepare(
          `INSERT INTO editions (pondok_id, round, title, date_label)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(pondok_id, round) DO UPDATE SET title = excluded.title, date_label = excluded.date_label`
        ).bind(pondok.id, roundNumber, title, dateLabel),
      ];

      pairs.forEach(([home, away], idx) => {
        const matchId = createId('m');
        const sortOrder = startOrder + idx + 1;
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO matches (id, pondok_id, round, home_team_id, away_team_id, match_date, status, home_score, away_score, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, 'upcoming', 0, 0, ?)`
          ).bind(matchId, pondok.id, roundNumber, home, away, `Laga ${sortOrder}`, sortOrder)
        );
      });

      await c.env.DB.batch(statements);

      return c.json({ success: true, count: pairs.length });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat edisi';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/p/:slug/editions/info', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const body = await c.req.json();
      const roundNumber = Number(body.round);
      if (!Number.isInteger(roundNumber) || roundNumber < 1) {
        return c.json({ success: false, error: 'Nomor edisi tidak valid' }, 400);
      }

      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim()
          : `Edisi ${roundNumber}`;
      const dateLabel = typeof body.dateLabel === 'string' ? body.dateLabel.trim() : '';

      await c.env.DB.prepare(
        `INSERT INTO editions (pondok_id, round, title, date_label)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(pondok_id, round) DO UPDATE SET title = excluded.title, date_label = excluded.date_label`
      )
        .bind(pondok.id, roundNumber, title, dateLabel)
        .run();

      return c.json({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan info edisi';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.delete('/api/p/:slug/editions/:round', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const roundNumber = Number(c.req.param('round'));
      if (!Number.isInteger(roundNumber) || roundNumber < 1) {
        return c.json({ success: false, error: 'Nomor edisi tidak valid' }, 400);
      }

      await c.env.DB.batch([
        c.env.DB.prepare(
          `DELETE FROM match_goals
           WHERE pondok_id = ? AND match_id IN (SELECT id FROM matches WHERE pondok_id = ? AND round = ?)`
        ).bind(pondok.id, pondok.id, roundNumber),
        c.env.DB.prepare('DELETE FROM matches WHERE pondok_id = ? AND round = ?').bind(
          pondok.id,
          roundNumber
        ),
        c.env.DB.prepare('DELETE FROM editions WHERE pondok_id = ? AND round = ?').bind(
          pondok.id,
          roundNumber
        ),
      ]);

      return c.json({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus edisi';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/p/:slug/matches', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const body = await c.req.json();
      const roundNumber = Number(body.round);
      const homeTeamId = typeof body.homeTeamId === 'string' ? body.homeTeamId : '';
      const awayTeamId = typeof body.awayTeamId === 'string' ? body.awayTeamId : '';
      const matchDate =
        typeof body.matchDate === 'string' && body.matchDate.trim()
          ? body.matchDate.trim()
          : 'Laga Tambahan';

      if (!Number.isInteger(roundNumber) || roundNumber < 1) {
        return c.json({ success: false, error: 'Nomor edisi tidak valid' }, 400);
      }
      if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) {
        return c.json({ success: false, error: 'Tim Home dan Tim Away harus berbeda dan valid' }, 400);
      }

      const validTeams = await c.env.DB.prepare(
        'SELECT id FROM teams WHERE pondok_id = ? AND id IN (?, ?)'
      )
        .bind(pondok.id, homeTeamId, awayTeamId)
        .all<{ id: string }>();

      if ((validTeams.results || []).length !== 2) {
        return c.json({ success: false, error: 'Tim tidak ditemukan pada pondok ini' }, 400);
      }

      const maxOrderRow = await c.env.DB.prepare(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM matches WHERE pondok_id = ? AND round = ?'
      )
        .bind(pondok.id, roundNumber)
        .first<{ max_order: number }>();

      const sortOrder = Number(maxOrderRow?.max_order || 0) + 1;
      const matchId = createId('m');

      await c.env.DB.batch([
        c.env.DB.prepare(
          `INSERT INTO editions (pondok_id, round, title, date_label)
           VALUES (?, ?, ?, '')
           ON CONFLICT(pondok_id, round) DO NOTHING`
        ).bind(pondok.id, roundNumber, `Edisi ${roundNumber}`),
        c.env.DB.prepare(
          `INSERT INTO matches (id, pondok_id, round, home_team_id, away_team_id, match_date, status, home_score, away_score, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, 'upcoming', 0, 0, ?)`
        ).bind(matchId, pondok.id, roundNumber, homeTeamId, awayTeamId, matchDate, sortOrder),
      ]);

      return c.json({ success: true, id: matchId, sortOrder }, 201);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menambah pertandingan';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.post('/api/p/:slug/matches/:id', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const matchId = c.req.param('id');
      const body = await c.req.json();
      const homeScore = Number(body.homeScore);
      const awayScore = Number(body.awayScore);
      const goals = Array.isArray(body.goals) ? body.goals : [];

      if (
        !Number.isInteger(homeScore) ||
        homeScore < 0 ||
        !Number.isInteger(awayScore) ||
        awayScore < 0
      ) {
        return c.json({ success: false, error: 'Skor harus berupa bilangan bulat >= 0' }, 400);
      }

      const match = await c.env.DB.prepare(
        'SELECT id, home_team_id, away_team_id FROM matches WHERE id = ? AND pondok_id = ?'
      )
        .bind(matchId, pondok.id)
        .first<Pick<MatchRow, 'id' | 'home_team_id' | 'away_team_id'>>();

      if (!match) {
        return c.json({ success: false, error: 'Pertandingan tidak ditemukan' }, 404);
      }

      const statements: D1PreparedStatement[] = [
        c.env.DB.prepare(
          `UPDATE matches
           SET home_score = ?, away_score = ?, status = 'finished'
           WHERE id = ? AND pondok_id = ?`
        ).bind(homeScore, awayScore, matchId, pondok.id),
        c.env.DB.prepare('DELETE FROM match_goals WHERE match_id = ? AND pondok_id = ?').bind(
          matchId,
          pondok.id
        ),
      ];

      for (const g of goals) {
        const teamId = typeof g?.teamId === 'string' ? g.teamId : '';
        const playerName = typeof g?.playerName === 'string' ? g.playerName.trim() : '';
        if (
          playerName &&
          (teamId === match.home_team_id || teamId === match.away_team_id)
        ) {
          const goalId = createId('g');
          statements.push(
            c.env.DB.prepare(
              'INSERT INTO match_goals (id, pondok_id, match_id, team_id, player_name) VALUES (?, ?, ?, ?, ?)'
            ).bind(goalId, pondok.id, matchId, teamId, playerName)
          );
        }
      }

      await c.env.DB.batch(statements);

      return c.json({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan hasil pertandingan';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.delete('/api/p/:slug/matches/:id', requirePondokAdmin, async (c) => {
    try {
      const pondok = c.get('pondok');
      const matchId = c.req.param('id');

      const existing = await c.env.DB.prepare(
        'SELECT id FROM matches WHERE id = ? AND pondok_id = ?'
      )
        .bind(matchId, pondok.id)
        .first<{ id: string }>();

      if (!existing) {
        return c.json({ success: false, error: 'Pertandingan tidak ditemukan' }, 404);
      }

      await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM match_goals WHERE match_id = ? AND pondok_id = ?').bind(
          matchId,
          pondok.id
        ),
        c.env.DB.prepare('DELETE FROM matches WHERE id = ? AND pondok_id = ?').bind(
          matchId,
          pondok.id
        ),
      ]);

      return c.json({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus pertandingan';
      return c.json({ success: false, error: msg }, 500);
    }
  });

  app.all('/api/*', (c) => {
    return c.json({ success: false, error: 'Endpoint API tidak ditemukan' }, 404);
  });

  app.get('*', async (c) => {
    if (c.env.ASSETS) {
      const res = await c.env.ASSETS.fetch(c.req.raw);
      if (res.status === 404) {
        const url = new URL(c.req.url);
        if (!url.pathname.includes('.')) {
          return await c.env.ASSETS.fetch(new Request(new URL('/index.html', url.origin)));
        }
      }
      return res;
    }
    return c.text('Liga Futsal Pondok Backend');
  });

  return app;
}

const app = createApp();
export default app;
