import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT =
  process.env.NODE_ENV === 'production' ? Number(process.env.PORT || 3000) : 3000;
const TIMETREE_ALIAS = 'bilog_csm';
const TIMETREE_HEADERS = {
  'X-Timetreea': 'web/2.1.0/ja',
  Accept: 'application/json',
};
const CACHE_TTL_MS = 60 * 1000;

interface UpcomingArticle {
  id: string;
  title: string;
  publishDate: string; // YYYY-MM-DD (JST)
  publishTime: string; // HH:MM (JST)
  headline: string;
  note: string;
  overview: string;
  labelName: string;
  linkUrl: string;
  url: string;
}

interface CachePayload {
  fetchedAt: number;
  upcoming: UpcomingArticle[];
  calendarOverview: string;
}

interface RawTimeTreeEvent {
  id?: string | number;
  title?: string;
  headline?: string;
  note?: string;
  overview?: string;
  link_url?: string;
  url?: string;
  public_calendar_label?: { name?: string } | null;
  status?: number;
  all_day?: boolean;
  start_at?: number;
  recurrences?: string[] | null;
}

let cache: CachePayload | null = null;

function getTodayJstStr(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

function getJstPartsFromMs(ms: number): { dateStr: string; timeStr: string } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    timeStr: `${get('hour')}:${get('minute')}`,
  };
}

function sanitizeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^https:\/\/[^\s]+$/i.test(trimmed) ? trimmed : '';
}

async function fetchTimeTreeData(
  force = false
): Promise<{ upcoming: UpcomingArticle[]; calendarOverview: string }> {
  if (!force && cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return { upcoming: cache.upcoming, calendarOverview: cache.calendarOverview };
  }

  const now = Date.now();
  const from = now - 24 * 60 * 60 * 1000;
  const to = now + 90 * 24 * 60 * 60 * 1000;
  const eventsUrl = `https://timetreeapp.com/api/v2/public_calendars/${TIMETREE_ALIAS}/public_events?from=${from}&to=${to}&limit=50`;
  const calendarUrl = `https://timetreeapp.com/api/v2/public_calendars/${TIMETREE_ALIAS}`;

  const [eventsRes, calendarRes] = await Promise.all([
    fetch(eventsUrl, { headers: TIMETREE_HEADERS, signal: AbortSignal.timeout(8000) }),
    fetch(calendarUrl, { headers: TIMETREE_HEADERS, signal: AbortSignal.timeout(8000) }).catch(
      () => null
    ),
  ]);

  if (!eventsRes.ok) {
    throw new Error(`TimeTree upstream returned HTTP ${eventsRes.status}`);
  }

  let calendarOverview = cache?.calendarOverview ?? '';
  if (calendarRes && calendarRes.ok) {
    try {
      const calJson = (await calendarRes.json()) as {
        public_calendar?: { overview?: string };
      };
      if (typeof calJson.public_calendar?.overview === 'string') {
        calendarOverview = calJson.public_calendar.overview.replace(/\r\n/g, '\n').trim();
      }
    } catch {
      // Keep previous calendar overview if metadata parse fails.
    }
  }

  const json = (await eventsRes.json()) as { public_events?: RawTimeTreeEvent[] };
  const events = Array.isArray(json.public_events) ? json.public_events : [];
  const todayJst = getTodayJstStr();

  const parsed: UpcomingArticle[] = [];
  for (const ev of events) {
    if (!ev || typeof ev.title !== 'string' || typeof ev.start_at !== 'number') continue;
    if (ev.status !== undefined && ev.status !== 1) continue;

    const title = ev.title.trim();
    if (!title) continue;

    // Skip the generic recurring placeholder ("Bilog記事更新予定").
    if (
      Array.isArray(ev.recurrences) &&
      ev.recurrences.length > 0 &&
      title === 'Bilog記事更新予定'
    ) {
      continue;
    }

    let publishDate: string;
    let publishTime: string;
    if (ev.all_day) {
      publishDate = new Date(ev.start_at).toISOString().slice(0, 10);
      publishTime = '18:00';
    } else {
      const jst = getJstPartsFromMs(ev.start_at);
      publishDate = jst.dateStr;
      publishTime = jst.timeStr;
    }

    if (publishDate < todayJst) continue;

    parsed.push({
      id: String(ev.id ?? `${publishDate}-${title}`),
      title: title.slice(0, 120),
      publishDate,
      publishTime,
      headline: typeof ev.headline === 'string' ? ev.headline.trim().slice(0, 200) : '',
      note: typeof ev.note === 'string' ? ev.note.trim().slice(0, 600) : '',
      overview: typeof ev.overview === 'string' ? ev.overview.trim().slice(0, 600) : '',
      labelName:
        typeof ev.public_calendar_label?.name === 'string'
          ? ev.public_calendar_label.name.trim().slice(0, 40)
          : '',
      linkUrl: sanitizeHttpsUrl(ev.link_url),
      url: sanitizeHttpsUrl(ev.url),
    });
  }

  parsed.sort((a, b) =>
    `${a.publishDate}T${a.publishTime}`.localeCompare(`${b.publishDate}T${b.publishTime}`)
  );

  cache = {
    fetchedAt: Date.now(),
    upcoming: parsed,
    calendarOverview,
  };
  return { upcoming: parsed, calendarOverview };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/bilog-upcoming', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      const data = await fetchTimeTreeData(force);
      res.setHeader('Cache-Control', force ? 'no-store' : 'public, max-age=30');
      res.json({
        next: data.upcoming[0] ?? null,
        upcoming: data.upcoming,
        calendarOverview: data.calendarOverview,
        fetchedAt: cache?.fetchedAt ?? Date.now(),
      });
    } catch (error) {
      console.warn('Failed to fetch TimeTree calendar events:', error);
      if (cache) {
        res.json({
          next: cache.upcoming[0] ?? null,
          upcoming: cache.upcoming,
          calendarOverview: cache.calendarOverview,
          fetchedAt: cache.fetchedAt,
          stale: true,
        });
        return;
      }
      res.status(502).json({
        next: null,
        upcoming: [],
        calendarOverview: '',
        error: 'TimeTreeカレンダーの予定を取得できませんでした。',
      });
    }
  });

  const ALLOWED_WIDGET_ORIGINS = new Set([
    'https://bilog.csmarin.com',
    'https://hub.csmarin.com',
    'https://csm-hub.ai.studio',
    'https://ais-dev-nnepheeweok5qygh3iety3-816525149063.asia-southeast1.run.app',
    'https://ais-pre-nnepheeweok5qygh3iety3-816525149063.asia-southeast1.run.app',
    'http://localhost:3000',
  ]);

  // Allow ES module loading of the Bilog widget from bilog.csmarin.com.
  app.use('/bilog-widget.js', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    next();
  });

  app.get('/api/bilog-widget-config', (req, res) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && ALLOWED_WIDGET_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as Record<string, unknown>;
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({
        projectId: raw.projectId ?? '',
        appId: raw.appId ?? '',
        apiKey: raw.apiKey ?? '',
        authDomain: raw.authDomain ?? '',
        firestoreDatabaseId: raw.firestoreDatabaseId ?? '',
        storageBucket: raw.storageBucket ?? '',
        messagingSenderId: raw.messagingSenderId ?? '',
      });
    } catch (error) {
      console.error('Failed to read firebase-applet-config.json:', error);
      res.status(500).json({ error: 'Firebase client config unavailable.' });
    }
  });

  app.post('/api/verify-turnstile', express.json({ limit: '16kb' }), async (req, res) => {
    const secret = (process.env.TURNSTILE_SECRET_KEY ?? '').trim();
    res.setHeader('Cache-Control', 'no-store');
    if (!secret) {
      res.status(503).json({ ok: false, error: 'Turnstile secret key is not configured.' });
      return;
    }

    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token || token.length > 2048) {
      res.status(400).json({ ok: false, error: 'Missing or invalid Turnstile token.' });
      return;
    }

    try {
      const form = new URLSearchParams({
        secret,
        response: token,
      });
      const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (!verifyRes.ok) {
        res.status(502).json({ ok: false, error: 'Turnstile verification service unavailable.' });
        return;
      }
      const data = (await verifyRes.json()) as { success?: boolean };
      if (!data.success) {
        res.status(403).json({ ok: false, error: 'Turnstile verification failed.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.warn('Turnstile verification error:', error);
      res.status(502).json({ ok: false, error: 'Turnstile verification request failed.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CSM-Hub server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CSM-Hub server:', err);
  process.exit(1);
});
