import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Heart, RefreshCw, Search } from 'lucide-react';
import { fetchWpArticles, type WpFeedArticle } from '../lib/wpFeed';

interface WpArticleFeedProps {
  title: string;
  endpointBase: string;
  accent: 'black' | 'sky';
  perPage?: number;
  searchable?: boolean;
  showThumbnails?: boolean;
  bookmarkedIds?: Set<string>;
  busyArticleId?: string | null;
  onToggleBookmark?: (article: WpFeedArticle) => void;
}

const ACCENT_STYLES = {
  black: {
    hoverBorder: 'hover:border-neutral-900',
    hoverText: 'group-hover:text-neutral-950',
    catText: 'text-neutral-950',
    linkText: 'text-neutral-950',
    focusBorder: 'focus:border-neutral-950',
    thumbBg: 'bg-neutral-100',
    bookmarkActive: 'bg-neutral-950 text-white border-neutral-950 hover:bg-neutral-800',
  },
  sky: {
    hoverBorder: 'hover:border-csm-cyan',
    hoverText: 'group-hover:text-sky-700',
    catText: 'text-sky-700',
    linkText: 'text-sky-700',
    focusBorder: 'focus:border-csm-cyan',
    thumbBg: 'bg-csm-cyan-soft',
    bookmarkActive: 'bg-sky-700 text-white border-sky-700 hover:bg-sky-800',
  },
} as const;

export function WpArticleFeed({
  title,
  endpointBase,
  accent,
  perPage = 6,
  searchable = false,
  showThumbnails = true,
  bookmarkedIds,
  busyArticleId = null,
  onToggleBookmark,
}: WpArticleFeedProps) {
  const styles = ACCENT_STYLES[accent];
  const [articles, setArticles] = useState<WpFeedArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [failedThumbs, setFailedThumbs] = useState<Record<number, boolean>>({});

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(false);
      try {
        const items = await fetchWpArticles(endpointBase, perPage, force);
        setArticles(items);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [endpointBase, perPage]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [articles, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h4 className="text-sm font-bold text-slate-900">{title}</h4>

        <div className="flex items-center gap-2">
          {searchable && (
            <div className="relative flex-1 sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="記事を検索..."
                aria-label="記事を検索"
                className={`w-full bg-white border border-slate-200 csm-leaf-sm pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${styles.focusBorder} transition-colors`}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="最新記事を再読み込み"
            className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1.5 csm-leaf-sm text-xs font-medium text-slate-700 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>更新</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="bg-slate-50 border border-slate-200 csm-leaf h-56 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-slate-50 border border-slate-200 csm-leaf p-6 text-center space-y-3">
          <p className="text-xs text-slate-600">記事を読み込めませんでした。</p>
          <button
            type="button"
            onClick={() => void load(true)}
            className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 csm-leaf-sm text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>再試行</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 csm-leaf p-8 text-center">
          <p className="text-xs text-slate-600">該当する記事はありません。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {filtered.map((article) => {
            const hasThumb =
              showThumbnails && article.thumbnailUrl && !failedThumbs[article.id];
            return (
              <article
                key={article.id}
                className={`group bg-white border border-slate-200 ${styles.hoverBorder} csm-leaf overflow-hidden flex flex-col justify-between shadow-xs transition-colors`}
              >
                <a
                  href={article.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block flex-1"
                >
                  {showThumbnails && (
                    <div
                      className={`aspect-[16/9] w-full overflow-hidden border-b border-slate-100 ${styles.thumbBg} flex items-center justify-center`}
                    >
                      {hasThumb ? (
                        <img
                          src={article.thumbnailUrl ?? ''}
                          alt={article.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          onError={() =>
                            setFailedThumbs((prev) => ({ ...prev, [article.id]: true }))
                          }
                        />
                      ) : (
                        <img
                          src="/assets/aistudio/___________f93de22f.png"
                          alt=""
                          aria-hidden="true"
                          referrerPolicy="no-referrer"
                          className="w-20 h-auto opacity-30 select-none"
                        />
                      )}
                    </div>
                  )}

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      {article.category && (
                        <>
                          <span className={`font-bold ${styles.catText}`}>
                            {article.category}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="tabular-nums">{article.date}</span>
                    </div>
                    <h5
                      className={`font-bold text-sm text-slate-900 ${styles.hoverText} transition-colors leading-snug line-clamp-2`}
                    >
                      {article.title}
                    </h5>
                    {article.excerpt && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {article.excerpt}
                      </p>
                    )}
                  </div>
                </a>

                <div
                  className={`px-5 py-3 border-t border-slate-100 flex items-center gap-3 text-xs font-bold ${
                    onToggleBookmark ? 'justify-between' : 'justify-end'
                  }`}
                >
                  {onToggleBookmark && (() => {
                    const idStr = String(article.id);
                    const saved = bookmarkedIds?.has(idStr) ?? false;
                    const busy = busyArticleId === idStr;
                    return (
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(article)}
                        disabled={busy}
                        aria-pressed={saved}
                        aria-label={saved ? 'これすきを解除' : 'これすきに保存'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 csm-leaf-sm border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                          saved
                            ? styles.bookmarkActive
                            : 'bg-white border-slate-200 text-slate-700 hover:border-neutral-900 hover:text-neutral-950'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 shrink-0 ${saved ? 'fill-current' : ''}`} />
                        <span>これすき</span>
                      </button>
                    );
                  })()}
                  <a
                    href={article.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 ${styles.linkText} hover:underline whitespace-nowrap shrink-0`}
                  >
                    <span>記事を開く</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
