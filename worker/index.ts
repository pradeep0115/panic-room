// Cloudflare Worker API for PANIC ROOM: Global Leaderboards & Anonymous Cloud Save Sync (D1).
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
}
interface Fetcher {
  fetch(request: Request): Promise<Response>;
}
interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });

const SAFE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeSyncCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 8; i++) out += SAFE_CHARS[bytes[i] % SAFE_CHARS.length];
  return out;
}

function validBoard(b: string): boolean {
  return b === 'overall' || b === 'endless' || /^daily:\d{4}-\d{2}-\d{2}$/.test(b) || /^level:w\d{1,2}-l\d{1,2}$/.test(b);
}

function cleanNick(raw: unknown): string {
  return String(raw ?? '').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Survivor';
}

async function readBoundedJson(req: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
  const cl = Number(req.headers.get('content-length') || 0);
  if (cl > maxBytes) return null;
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(buf));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    try {
      if (url.pathname === '/api/health' && request.method === 'GET') {
        return json({ ok: true, service: 'panic-room-api' });
      }

      if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
        const board = (url.searchParams.get('board') || 'overall').slice(0, 32);
        if (!validBoard(board)) return json({ error: 'Invalid board' }, 400);
        const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 50) | 0));
        const rows = await env.DB.prepare(
          `SELECT guest_id, nickname, avatar, score, best_time, rooms, stars, updated_at
           FROM leaderboard_scores
           WHERE board = ?
           ORDER BY score DESC, COALESCE(best_time, 999999) ASC
           LIMIT ?`,
        ).bind(board, limit).all<{
          guest_id: string; nickname: string; avatar: number; score: number;
          best_time: number | null; rooms: number; stars: number; updated_at: number;
        }>();
        const entries = rows.results.map((r, i) => ({
          rank: i + 1,
          guestId: r.guest_id,
          nickname: r.nickname,
          avatar: r.avatar,
          score: r.score,
          bestTime: r.best_time,
          rooms: r.rooms,
          stars: r.stars,
          updatedAt: r.updated_at,
        }));
        return json({ board, entries });
      }

      if (url.pathname === '/api/score' && request.method === 'POST') {
        const body = await readBoundedJson(request, 4096);
        if (!body) return json({ error: 'Invalid JSON payload' }, 400);
        const board = String(body.board ?? '');
        const guestId = String(body.guestId ?? '');
        if (!validBoard(board)) return json({ error: 'Invalid board' }, 400);
        if (!/^guest-[0-9a-f]{16}$/.test(guestId)) return json({ error: 'Invalid guestId' }, 400);

        const nickname = cleanNick(body.nickname);
        const avatar = Math.max(0, Math.min(5, Number(body.avatar) | 0));
        const score = Math.max(0, Math.min(5_000_000, Math.round(Number(body.score) || 0)));
        const rooms = Math.max(0, Math.min(500, Number(body.rooms) | 0));
        const stars = Math.max(0, Math.min(300, Number(body.stars) | 0));
        const rawTime = body.bestTime;
        const bestTime = typeof rawTime === 'number' && isFinite(rawTime) && rawTime >= 1.0 && rawTime <= 7200 ? Number(rawTime.toFixed(2)) : null;
        const now = Date.now();

        // Anti-cheat sanity caps per board
        if (board === 'overall' && score > 1_000_000) return json({ error: 'Score out of bounds' }, 400);
        if (board.startsWith('daily:') && score > 25_000) return json({ error: 'Score out of bounds' }, 400);
        if (board.startsWith('level:') && score > 15_000) return json({ error: 'Score out of bounds' }, 400);

        await env.DB.prepare(
          `INSERT INTO leaderboard_scores (board, guest_id, nickname, avatar, score, best_time, rooms, stars, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(board, guest_id) DO UPDATE SET
             nickname = excluded.nickname,
             avatar = excluded.avatar,
             score = MAX(leaderboard_scores.score, excluded.score),
             best_time = CASE
               WHEN leaderboard_scores.best_time IS NULL THEN excluded.best_time
               WHEN excluded.best_time IS NULL THEN leaderboard_scores.best_time
               ELSE MIN(leaderboard_scores.best_time, excluded.best_time)
             END,
             rooms = MAX(leaderboard_scores.rooms, excluded.rooms),
             stars = MAX(leaderboard_scores.stars, excluded.stars),
             updated_at = excluded.updated_at`,
        ).bind(board, guestId, nickname, avatar, score, bestTime, rooms, stars, now).run();

        return json({ ok: true });
      }

      if (url.pathname === '/api/cloud-save' && request.method === 'POST') {
        const body = await readBoundedJson(request, 131072); // 128 KiB cap
        if (!body || !body.save || typeof body.save !== 'object') return json({ error: 'Invalid save payload' }, 400);
        const requestedCode = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
        const code = /^[A-Z0-9]{8}$/.test(requestedCode) ? requestedCode : makeSyncCode();
        const saveJson = JSON.stringify(body.save);
        if (saveJson.length > 120_000) return json({ error: 'Save too large' }, 413);
        await env.DB.prepare(
          `INSERT INTO cloud_saves (sync_code, save_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(sync_code) DO UPDATE SET save_json = excluded.save_json, updated_at = excluded.updated_at`,
        ).bind(code, saveJson, Date.now()).run();
        return json({ ok: true, code });
      }

      if (url.pathname === '/api/cloud-load' && request.method === 'GET') {
        const code = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!/^[A-Z0-9]{6,12}$/.test(code)) return json({ error: 'Invalid sync code' }, 400);
        const row = await env.DB.prepare('SELECT save_json, updated_at FROM cloud_saves WHERE sync_code = ?')
          .bind(code).first<{ save_json: string; updated_at: number }>();
        if (!row) return json({ error: 'Sync code not found' }, 404);
        return json({ ok: true, save: JSON.parse(row.save_json), updatedAt: row.updated_at });
      }

      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(JSON.stringify({ event: 'api_error', path: url.pathname, err: String(err) }));
      return json({ error: 'Internal server error' }, 500);
    }
  },
};
