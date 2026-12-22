import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { WpFeedArticle } from './wpFeed';

export const BILOG_BOOKMARKS_STORAGE_KEY = 'csm_bilog_bookmarks_v1';

// Mirrors firebase-blueprint.json BilogBookmark constraints verbatim.
export const BILOG_BOOKMARK_LIMITS = {
  uidMax: 128,
  articleIdMax: 32,
  titleMax: 200,
  linkMax: 400,
  excerptMax: 320,
  dateMax: 20,
  categoryMax: 60,
  thumbnailUrlMax: 500,
} as const;

const NUMERIC_ID_PATTERN = /^[0-9]+$/;
const HTTPS_URL_PATTERN = /^https:\/\/[^\s]+$/;

export interface BilogBookmark {
  articleId: string;
  title: string;
  link: string;
  excerpt: string;
  date: string;
  category: string;
  thumbnailUrl: string;
  createdAtMs: number;
}

function clampText(raw: string | undefined | null, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

function sanitizeHttpsUrl(raw: string | undefined | null, maxLen: number): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  return HTTPS_URL_PATTERN.test(trimmed) ? trimmed : '';
}

export function articleToBookmark(article: WpFeedArticle): BilogBookmark | null {
  const articleId = String(article.id).trim();
  if (
    !NUMERIC_ID_PATTERN.test(articleId) ||
    articleId.length > BILOG_BOOKMARK_LIMITS.articleIdMax
  ) {
    return null;
  }

  const link = sanitizeHttpsUrl(article.link, BILOG_BOOKMARK_LIMITS.linkMax);
  if (!link) return null;

  const title = clampText(article.title, BILOG_BOOKMARK_LIMITS.titleMax) || '無題';

  return {
    articleId,
    title,
    link,
    excerpt: clampText(article.excerpt, BILOG_BOOKMARK_LIMITS.excerptMax),
    date: clampText(article.date, BILOG_BOOKMARK_LIMITS.dateMax),
    category: clampText(article.category, BILOG_BOOKMARK_LIMITS.categoryMax),
    thumbnailUrl: sanitizeHttpsUrl(
      article.thumbnailUrl,
      BILOG_BOOKMARK_LIMITS.thumbnailUrlMax
    ),
    createdAtMs: Date.now(),
  };
}

export function bookmarkToWpArticle(bookmark: BilogBookmark): WpFeedArticle {
  return {
    id: Number(bookmark.articleId),
    title: bookmark.title,
    excerpt: bookmark.excerpt,
    date: bookmark.date,
    link: bookmark.link,
    category: bookmark.category,
    thumbnailUrl: bookmark.thumbnailUrl || null,
  };
}

function toTimestampMs(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value) {
    return (value as Timestamp).toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return 0;
}

export async function fetchUserBilogBookmarks(uid: string): Promise<BilogBookmark[]> {
  const path = `csmBookmarks/${uid}/articles`;
  try {
    const q = query(
      collection(db, 'csmBookmarks', uid, 'articles'),
      where('uid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const items: BilogBookmark[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const articleId = typeof data.articleId === 'string' ? data.articleId : docSnap.id;
      const link = typeof data.link === 'string' ? data.link : '';
      const title = typeof data.title === 'string' ? data.title : '';
      if (!articleId || !link || !title) return;
      items.push({
        articleId,
        title,
        link,
        excerpt: typeof data.excerpt === 'string' ? data.excerpt : '',
        date: typeof data.date === 'string' ? data.date : '',
        category: typeof data.category === 'string' ? data.category : '',
        thumbnailUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : '',
        createdAtMs: toTimestampMs(data.createdAt),
      });
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addUserBilogBookmark(
  uid: string,
  article: WpFeedArticle
): Promise<BilogBookmark> {
  const bookmark = articleToBookmark(article);
  if (!bookmark) {
    throw new Error('この記事は保存できない形式です。');
  }

  const path = `csmBookmarks/${uid}/articles/${bookmark.articleId}`;
  try {
    await setDoc(doc(db, 'csmBookmarks', uid, 'articles', bookmark.articleId), {
      uid,
      articleId: bookmark.articleId,
      title: bookmark.title,
      link: bookmark.link,
      excerpt: bookmark.excerpt,
      date: bookmark.date,
      category: bookmark.category,
      thumbnailUrl: bookmark.thumbnailUrl,
      createdAt: serverTimestamp(),
    });
    return bookmark;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeUserBilogBookmark(
  uid: string,
  articleId: string
): Promise<void> {
  if (!NUMERIC_ID_PATTERN.test(articleId)) {
    throw new Error('記事IDが不正です。');
  }
  const path = `csmBookmarks/${uid}/articles/${articleId}`;
  try {
    await deleteDoc(doc(db, 'csmBookmarks', uid, 'articles', articleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importLocalBookmarksToFirestore(
  uid: string,
  localItems: BilogBookmark[],
  existingIds: Set<string>
): Promise<BilogBookmark[]> {
  const toImport = localItems
    .filter((item) => !existingIds.has(item.articleId))
    .slice(0, 50);
  if (toImport.length === 0) return [];

  const path = `csmBookmarks/${uid}/articles`;
  try {
    const batch = writeBatch(db);
    const saved: BilogBookmark[] = [];
    for (const item of toImport) {
      const normalized = articleToBookmark(bookmarkToWpArticle(item));
      if (!normalized) continue;
      const ref = doc(db, 'csmBookmarks', uid, 'articles', normalized.articleId);
      batch.set(ref, {
        uid,
        articleId: normalized.articleId,
        title: normalized.title,
        link: normalized.link,
        excerpt: normalized.excerpt,
        date: normalized.date,
        category: normalized.category,
        thumbnailUrl: normalized.thumbnailUrl,
        createdAt: serverTimestamp(),
      });
      saved.push({ ...normalized, createdAtMs: Date.now() });
    }
    if (saved.length > 0) {
      await batch.commit();
    }
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function loadLocalBilogBookmarks(): BilogBookmark[] {
  try {
    const raw = window.localStorage.getItem(BILOG_BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid: BilogBookmark[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as Partial<BilogBookmark>;
      if (
        typeof candidate.articleId !== 'string' ||
        !NUMERIC_ID_PATTERN.test(candidate.articleId) ||
        typeof candidate.title !== 'string' ||
        typeof candidate.link !== 'string' ||
        !HTTPS_URL_PATTERN.test(candidate.link)
      ) {
        continue;
      }
      valid.push({
        articleId: candidate.articleId.slice(0, BILOG_BOOKMARK_LIMITS.articleIdMax),
        title: clampText(candidate.title, BILOG_BOOKMARK_LIMITS.titleMax) || '無題',
        link: sanitizeHttpsUrl(candidate.link, BILOG_BOOKMARK_LIMITS.linkMax),
        excerpt: clampText(candidate.excerpt, BILOG_BOOKMARK_LIMITS.excerptMax),
        date: clampText(candidate.date, BILOG_BOOKMARK_LIMITS.dateMax),
        category: clampText(candidate.category, BILOG_BOOKMARK_LIMITS.categoryMax),
        thumbnailUrl: sanitizeHttpsUrl(
          candidate.thumbnailUrl,
          BILOG_BOOKMARK_LIMITS.thumbnailUrlMax
        ),
        createdAtMs:
          typeof candidate.createdAtMs === 'number' && Number.isFinite(candidate.createdAtMs)
            ? candidate.createdAtMs
            : 0,
      });
    }
    return valid.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 100);
  } catch {
    return [];
  }
}

export function saveLocalBilogBookmarks(items: BilogBookmark[]): void {
  try {
    window.localStorage.setItem(
      BILOG_BOOKMARKS_STORAGE_KEY,
      JSON.stringify(items.slice(0, 100))
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export function clearLocalBilogBookmarks(): void {
  try {
    window.localStorage.removeItem(BILOG_BOOKMARKS_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
