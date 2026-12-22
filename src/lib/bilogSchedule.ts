import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export const BILOG_ADMIN_EMAIL = 'tailangwuyan31@gmail.com';
export const BILOG_SCHEDULE_COLLECTION = 'bilogSchedule';
export const BILOG_SCHEDULE_DOC_ID = 'next';
export const BILOG_DEFAULT_TIME = '18:00';

export const BILOG_SCHEDULE_LIMITS = {
  titleMin: 1,
  titleMax: 100,
  noteMax: 160,
} as const;

export const BILOG_SCHEDULE_PATTERNS = {
  publishDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  publishTime: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
} as const;

export interface BilogSchedule {
  title: string;
  publishDate: string; // YYYY-MM-DD (JST)
  publishTime: string; // HH:MM (JST), default 18:00
  note: string;
  headline?: string;
  overview?: string;
  labelName?: string;
  linkUrl?: string;
  enabled: boolean;
  source?: 'manual' | 'timetree';
  url?: string;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export interface TimeTreeUpcomingEvent {
  id: string;
  title: string;
  publishDate: string; // YYYY-MM-DD (JST)
  publishTime: string; // HH:MM (JST)
  headline?: string;
  note: string;
  overview?: string;
  labelName?: string;
  linkUrl?: string;
  url: string;
}

export interface BilogScheduleFormInput {
  title: string;
  publishDate: string;
  publishTime: string;
  note: string;
  enabled: boolean;
}

export function isBilogAdminUser(
  user: { email?: string | null; emailVerified?: boolean } | null | undefined
): boolean {
  return Boolean(
    user && user.emailVerified === true && user.email?.toLowerCase() === BILOG_ADMIN_EMAIL
  );
}

/** Returns current date & time parts in Asia/Tokyo (JST). */
export function getNowJstParts(date = new Date()): {
  dateStr: string;
  timeStr: string;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  const hh = get('hour');
  const mm = get('minute');
  const ss = get('second');
  return {
    dateStr: `${y}-${m}-${d}`,
    timeStr: `${hh}:${mm}`,
    hours: Number(hh),
    minutes: Number(mm),
    seconds: Number(ss),
  };
}

/** Converts a JST YYYY-MM-DD + HH:MM into epoch milliseconds. */
export function parseJstDateTimeMs(dateStr: string, timeStr: string): number | null {
  if (
    !BILOG_SCHEDULE_PATTERNS.publishDate.test(dateStr) ||
    !BILOG_SCHEDULE_PATTERNS.publishTime.test(timeStr)
  ) {
    return null;
  }
  const iso = `${dateStr}T${timeStr}:00+09:00`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** Picks manual override if still upcoming, otherwise falls back to TimeTree's next event. */
export function resolveActiveBilogSchedule(
  manual: BilogSchedule | null,
  timeTreeUpcoming: TimeTreeUpcomingEvent[],
  nowMs = Date.now()
): BilogSchedule | null {
  if (manual && manual.enabled) {
    const manualMs = parseJstDateTimeMs(manual.publishDate, manual.publishTime);
    if (manualMs !== null && manualMs > nowMs - 60 * 60 * 1000) {
      return { ...manual, source: 'manual' };
    }
  }

  for (const ev of timeTreeUpcoming) {
    const evMs = parseJstDateTimeMs(ev.publishDate, ev.publishTime);
    if (evMs !== null && evMs > nowMs - 60 * 60 * 1000) {
      return {
        title: ev.title,
        publishDate: ev.publishDate,
        publishTime: ev.publishTime,
        headline: ev.headline,
        note: ev.note,
        overview: ev.overview,
        labelName: ev.labelName,
        linkUrl: ev.linkUrl,
        enabled: true,
        source: 'timetree',
        url: ev.url,
      };
    }
  }

  return null;
}

export function formatDateWithWeekday(dateStr: string): string {
  const ms = parseJstDateTimeMs(dateStr, '12:00');
  if (ms === null) return dateStr;
  const weekday = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    weekday: 'short',
  }).format(new Date(ms));
  const [y, m, d] = dateStr.split('-');
  return `${y}年${Number(m)}月${Number(d)}日（${weekday}）`;
}

/** Returns true when current time is inside the pre-release approach window (default 5 min before target). */
export function isInApproachWindow(
  schedule: BilogSchedule | null,
  nowMs = Date.now(),
  windowMinutes = 5
): boolean {
  if (!schedule || !schedule.enabled) return false;
  const targetMs = parseJstDateTimeMs(schedule.publishDate, schedule.publishTime);
  if (targetMs === null) return false;
  const diffMs = targetMs - nowMs;
  return diffMs > 0 && diffMs <= windowMinutes * 60 * 1000;
}

export function formatRemainingCountdown(targetMs: number, nowMs = Date.now()): string | null {
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return null;
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `あと ${days}日 ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `あと ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export function validateBilogScheduleForm(
  input: BilogScheduleFormInput
): Partial<Record<keyof BilogScheduleFormInput, string>> {
  const errors: Partial<Record<keyof BilogScheduleFormInput, string>> = {};
  const title = input.title.trim();
  const note = input.note.trim();

  if (title.length < BILOG_SCHEDULE_LIMITS.titleMin) {
    errors.title = '次回記事のタイトルを入力してください。';
  } else if (title.length > BILOG_SCHEDULE_LIMITS.titleMax) {
    errors.title = `タイトルは${BILOG_SCHEDULE_LIMITS.titleMax}文字以内で入力してください。`;
  }

  if (!BILOG_SCHEDULE_PATTERNS.publishDate.test(input.publishDate)) {
    errors.publishDate = '公開予定日を YYYY-MM-DD 形式で入力してください。';
  }

  if (!BILOG_SCHEDULE_PATTERNS.publishTime.test(input.publishTime)) {
    errors.publishTime = '公開予定時刻を HH:MM 形式で入力してください。';
  }

  if (note.length > BILOG_SCHEDULE_LIMITS.noteMax) {
    errors.note = `ひとこと案内は${BILOG_SCHEDULE_LIMITS.noteMax}文字以内で入力してください。`;
  }

  return errors;
}

export function buildBilogApproachText(schedule: BilogSchedule | null): string {
  if (schedule?.title?.trim()) {
    return `まもなく1番線に、「${schedule.title.trim()}」が参ります。`;
  }
  return 'まもなく1番線に、18時更新のBilog最新記事が参ります。';
}

export interface TimeTreeFeedResult {
  upcoming: TimeTreeUpcomingEvent[];
  calendarOverview: string;
}

export async function fetchTimeTreeUpcoming(refresh = false): Promise<TimeTreeFeedResult> {
  try {
    const url = refresh ? '/api/bilog-upcoming?refresh=1' : '/api/bilog-upcoming';
    const res = await fetch(url, refresh ? { cache: 'no-store' } : undefined);
    if (!res.ok) return { upcoming: [], calendarOverview: '' };
    const data = (await res.json()) as {
      upcoming?: TimeTreeUpcomingEvent[];
      calendarOverview?: string;
    };
    return {
      upcoming: Array.isArray(data.upcoming) ? data.upcoming : [],
      calendarOverview: typeof data.calendarOverview === 'string' ? data.calendarOverview : '',
    };
  } catch (error) {
    console.warn('Could not load TimeTree upcoming events:', error);
    return { upcoming: [], calendarOverview: '' };
  }
}

export async function fetchBilogSchedule(): Promise<BilogSchedule | null> {
  const path = `${BILOG_SCHEDULE_COLLECTION}/${BILOG_SCHEDULE_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, BILOG_SCHEDULE_COLLECTION, BILOG_SCHEDULE_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data() as BilogSchedule;
    if (!data || typeof data.title !== 'string') return null;
    return { ...data, source: 'manual' };
  } catch (error) {
    // Public read should fail softly when offline or rules are pending deployment.
    console.warn('Could not load upcoming Bilog schedule:', path, error);
    return null;
  }
}

export async function saveBilogSchedule(input: BilogScheduleFormInput): Promise<BilogSchedule> {
  const uid = auth.currentUser?.uid;
  const path = `${BILOG_SCHEDULE_COLLECTION}/${BILOG_SCHEDULE_DOC_ID}`;
  if (!uid) {
    throw new Error('ログインが必要です。');
  }

  const normalized = {
    title: input.title.trim().slice(0, BILOG_SCHEDULE_LIMITS.titleMax),
    publishDate: input.publishDate.trim(),
    publishTime: input.publishTime.trim() || BILOG_DEFAULT_TIME,
    note: input.note.trim().slice(0, BILOG_SCHEDULE_LIMITS.noteMax),
    enabled: Boolean(input.enabled),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, BILOG_SCHEDULE_COLLECTION, BILOG_SCHEDULE_DOC_ID), normalized);
    return {
      title: normalized.title,
      publishDate: normalized.publishDate,
      publishTime: normalized.publishTime,
      note: normalized.note,
      enabled: normalized.enabled,
      source: 'manual',
      updatedBy: normalized.updatedBy,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearBilogSchedule(): Promise<void> {
  const path = `${BILOG_SCHEDULE_COLLECTION}/${BILOG_SCHEDULE_DOC_ID}`;
  try {
    await deleteDoc(doc(db, BILOG_SCHEDULE_COLLECTION, BILOG_SCHEDULE_DOC_ID));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
