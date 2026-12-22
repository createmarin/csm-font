export interface WpFeedArticle {
  id: number;
  title: string;
  excerpt: string;
  date: string;
  link: string;
  category: string;
  thumbnailUrl: string | null;
}

interface WpPostRaw {
  id: number;
  date: string;
  link: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  _embedded?: {
    'wp:term'?: Array<Array<{ name?: string }>>;
    'wp:featuredmedia'?: Array<{
      source_url?: string;
      media_details?: {
        sizes?: {
          medium_large?: { source_url?: string };
          medium?: { source_url?: string };
        };
      };
    }>;
  };
}

interface CacheEntry {
  fetchedAt: number;
  items: WpFeedArticle[];
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const feedCache = new Map<string, CacheEntry>();

function decodeHtmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const text = doc.body.textContent ?? '';
    return text.replace(/\[\s*…\s*\]|\[\s*\.\.\.\s*\]/g, '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function formatDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso.slice(0, 10);
  return `${match[1]}.${match[2]}.${match[3]}`;
}

function toSafeHttpsUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

const NUMERIC_ID_PATTERN = /^[0-9]{1,32}$/;

function parseWpPost(post: WpPostRaw, endpointBase: string): WpFeedArticle {
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const thumbRaw =
    media?.media_details?.sizes?.medium_large?.source_url ??
    media?.media_details?.sizes?.medium?.source_url ??
    media?.source_url ??
    null;
  const categoryRaw = post._embedded?.['wp:term']?.[0]?.[0]?.name ?? '';
  const excerpt = decodeHtmlToPlainText(post.excerpt?.rendered ?? '');
  return {
    id: post.id,
    title: decodeHtmlToPlainText(post.title?.rendered ?? '') || '無題',
    excerpt,
    date: formatDate(post.date ?? ''),
    link: toSafeHttpsUrl(post.link) ?? endpointBase,
    category: decodeHtmlToPlainText(categoryRaw),
    thumbnailUrl: toSafeHttpsUrl(thumbRaw),
  };
}

export async function fetchWpArticles(
  endpointBase: string,
  perPage = 6,
  forceRefresh = false
): Promise<WpFeedArticle[]> {
  const url = `${endpointBase.replace(/\/$/, '')}/wp-json/wp/v2/posts?per_page=${perPage}&_embed=1`;

  if (!forceRefresh) {
    const cached = feedCache.get(url);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.items;
    }
  }

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data)) {
    throw new Error('Invalid feed response');
  }

  const items: WpFeedArticle[] = (data as WpPostRaw[]).map((post) =>
    parseWpPost(post, endpointBase)
  );

  feedCache.set(url, { fetchedAt: Date.now(), items });
  return items;
}

export async function fetchWpArticleById(
  endpointBase: string,
  postId: string
): Promise<WpFeedArticle> {
  const cleanId = postId.trim();
  if (!NUMERIC_ID_PATTERN.test(cleanId)) {
    throw new Error('Invalid article ID');
  }

  const url = `${endpointBase.replace(/\/$/, '')}/wp-json/wp/v2/posts/${cleanId}?_embed=1`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = (await response.json()) as unknown;
  if (!data || typeof data !== 'object' || typeof (data as WpPostRaw).id !== 'number') {
    throw new Error('Invalid article response');
  }

  return parseWpPost(data as WpPostRaw, endpointBase);
}
