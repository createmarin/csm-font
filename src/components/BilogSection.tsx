import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Calendar,
  Clock,
  ExternalLink,
  Heart,
  LogIn,
  Newspaper,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCsmAuth } from '../contexts/CsmAuthContext';
import {
  addUserBilogBookmark,
  articleToBookmark,
  bookmarkToWpArticle,
  clearLocalBilogBookmarks,
  fetchUserBilogBookmarks,
  importLocalBookmarksToFirestore,
  loadLocalBilogBookmarks,
  removeUserBilogBookmark,
  saveLocalBilogBookmarks,
  type BilogBookmark,
} from '../lib/bilogBookmarks';
import {
  BILOG_DEFAULT_TIME,
  BILOG_SCHEDULE_LIMITS,
  clearBilogSchedule,
  formatDateWithWeekday,
  formatRemainingCountdown,
  getNowJstParts,
  isBilogAdminUser,
  parseJstDateTimeMs,
  saveBilogSchedule,
  validateBilogScheduleForm,
  type BilogSchedule,
  type BilogScheduleFormInput,
} from '../lib/bilogSchedule';
import { fetchWpArticleById, type WpFeedArticle } from '../lib/wpFeed';
import { WpArticleFeed } from './WpArticleFeed';

const BILOG_URL = 'https://bilog.csmarin.com';
const TIMETREE_EMBED_URL =
  'https://timetreeapp.com/public_calendars/bilog_csm/embed/monthly?calendar_name=true&frame_color=%23111111';

interface BilogSectionProps {
  activeSchedule: BilogSchedule | null;
  manualSchedule: BilogSchedule | null;
  calendarOverview: string;
  loadingTimeTree: boolean;
  onRefreshTimeTree: () => void;
  onManualScheduleChange: (next: BilogSchedule | null) => void;
  isBroadcasting: boolean;
  broadcastText: string | null;
  onPlayApproach: () => void;
  onStopBroadcast: () => void;
  onNotify: (title: string, message: string) => void;
  pendingKoresukiId?: string | null;
  onClearPendingKoresuki?: () => void;
}

function createEmptyScheduleForm(seed?: BilogSchedule | null): BilogScheduleFormInput {
  if (seed) {
    return {
      title: seed.title,
      publishDate: seed.publishDate,
      publishTime: seed.publishTime,
      note: seed.note,
      enabled: seed.enabled,
    };
  }
  const jst = getNowJstParts();
  return {
    title: '',
    publishDate: jst.dateStr,
    publishTime: BILOG_DEFAULT_TIME,
    note: '',
    enabled: true,
  };
}

export function BilogSection({
  activeSchedule,
  manualSchedule,
  calendarOverview,
  loadingTimeTree,
  onRefreshTimeTree,
  onManualScheduleChange,
  isBroadcasting,
  broadcastText,
  onPlayApproach,
  onStopBroadcast,
  onNotify,
  pendingKoresukiId = null,
  onClearPendingKoresuki,
}: BilogSectionProps) {
  const { authReady, user, signInWithCsmId } = useCsmAuth();
  const canEdit = isBilogAdminUser(user);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<BilogScheduleFormInput>(() => createEmptyScheduleForm());
  const [errors, setErrors] = useState<Partial<Record<keyof BilogScheduleFormInput, string>>>({});
  const [countdown, setCountdown] = useState<string | null>(null);

  const [feedTab, setFeedTab] = useState<'latest' | 'bookmarks'>('latest');
  const [bookmarks, setBookmarks] = useState<BilogBookmark[]>([]);
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);
  const [busyArticleId, setBusyArticleId] = useState<string | null>(null);
  const [bookmarkQuery, setBookmarkQuery] = useState('');
  const [pendingLocalBookmarks, setPendingLocalBookmarks] = useState<BilogBookmark[]>([]);
  const [importingLocal, setImportingLocal] = useState(false);
  const [failedBookmarkThumbs, setFailedBookmarkThumbs] = useState<Record<string, boolean>>({});

  const [bookmarksLoaded, setBookmarksLoaded] = useState(false);
  const processedKoresukiRef = useRef<string | null>(null);

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;

    if (!user) {
      setBookmarks(loadLocalBilogBookmarks());
      setPendingLocalBookmarks([]);
      setLoadingBookmarks(false);
      setBookmarksLoaded(true);
      return;
    }

    setBookmarksLoaded(false);
    setLoadingBookmarks(true);
    void fetchUserBilogBookmarks(user.uid)
      .then((cloudItems) => {
        if (!active) return;
        setBookmarks(cloudItems);
        const cloudIds = new Set(cloudItems.map((b) => b.articleId));
        const localUnsaved = loadLocalBilogBookmarks().filter(
          (item) => !cloudIds.has(item.articleId)
        );
        setPendingLocalBookmarks(localUnsaved);
      })
      .catch(() => {
        if (!active) return;
        onNotifyRef.current(
          'これすきを読み込めませんでした',
          '保存済み記事の取得に失敗しました。通信状態をご確認のうえお試しください。'
        );
      })
      .finally(() => {
        if (active) {
          setLoadingBookmarks(false);
          setBookmarksLoaded(true);
        }
      });

    return () => {
      active = false;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!pendingKoresukiId || !authReady || !bookmarksLoaded) return;
    if (processedKoresukiRef.current === pendingKoresukiId) return;
    processedKoresukiRef.current = pendingKoresukiId;
    const postId = pendingKoresukiId;
    onClearPendingKoresuki?.();
    setFeedTab('bookmarks');

    void (async () => {
      try {
        const article = await fetchWpArticleById(BILOG_URL, postId);
        const idStr = String(article.id);
        const alreadySaved = bookmarks.some((item) => item.articleId === idStr);

        if (alreadySaved) {
          onNotifyRef.current(
            'すでに「これすき」に保存済みです',
            `「${article.title}」はすでにこれすき一覧に入っています。`
          );
          return;
        }

        if (!user) {
          const added = articleToBookmark(article);
          if (!added) {
            onNotifyRef.current('保存できませんでした', 'この記事の情報を保存できませんでした。');
            return;
          }
          setBookmarks((prev) => {
            const next = [added, ...prev.filter((item) => item.articleId !== added.articleId)];
            saveLocalBilogBookmarks(next);
            return next;
          });
          onNotifyRef.current(
            '「これすき」に保存しました',
            `「${article.title}」をこの端末に保存しました。CSM-IDでログインすると他の端末とも同期できます。`
          );
          return;
        }

        if (!user.emailVerified) {
          onNotifyRef.current(
            '保存できませんでした',
            'メールアドレスが確認済みのGoogleアカウントでログインしてください。'
          );
          return;
        }

        setBusyArticleId(idStr);
        try {
          const saved = await addUserBilogBookmark(user.uid, article);
          setBookmarks((prev) => [
            saved,
            ...prev.filter((item) => item.articleId !== saved.articleId),
          ]);
          onNotifyRef.current(
            '「これすき」に保存しました',
            `「${article.title}」をCSM-IDアカウントに保存しました。`
          );
        } finally {
          setBusyArticleId(null);
        }
      } catch {
        onNotifyRef.current(
          '記事を取得できませんでした',
          'Bilogから記事情報を読み込めませんでした。公開済みの記事かご確認ください。'
        );
      }
    })();
  }, [pendingKoresukiId, authReady, bookmarksLoaded, bookmarks, user, onClearPendingKoresuki]);

  const bookmarkedIds = useMemo(
    () => new Set(bookmarks.map((item) => item.articleId)),
    [bookmarks]
  );

  const filteredBookmarks = useMemo(() => {
    const q = bookmarkQuery.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.excerpt.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [bookmarks, bookmarkQuery]);

  const handleToggleBookmark = useCallback(
    async (article: WpFeedArticle) => {
      const idStr = String(article.id);
      const alreadySaved = bookmarkedIds.has(idStr);

      if (!user) {
        setBookmarks((prev) => {
          let next: BilogBookmark[];
          if (alreadySaved) {
            next = prev.filter((item) => item.articleId !== idStr);
          } else {
            const added = articleToBookmark(article);
            if (!added) return prev;
            next = [added, ...prev.filter((item) => item.articleId !== added.articleId)];
          }
          saveLocalBilogBookmarks(next);
          return next;
        });
        return;
      }

      if (!user.emailVerified) {
        onNotify(
          '保存できませんでした',
          'メールアドレスが確認済みのGoogleアカウントでログインしてください。'
        );
        return;
      }

      setBusyArticleId(idStr);
      try {
        if (alreadySaved) {
          await removeUserBilogBookmark(user.uid, idStr);
          setBookmarks((prev) => prev.filter((item) => item.articleId !== idStr));
        } else {
          const saved = await addUserBilogBookmark(user.uid, article);
          setBookmarks((prev) => [saved, ...prev.filter((item) => item.articleId !== saved.articleId)]);
        }
      } catch {
        onNotify(
          alreadySaved ? '解除できませんでした' : '保存できませんでした',
          '通信状態またはアカウント権限をご確認のうえ、もう一度お試しください。'
        );
      } finally {
        setBusyArticleId(null);
      }
    },
    [bookmarkedIds, user, onNotify]
  );

  const handleImportLocalBookmarks = useCallback(async () => {
    if (!user || pendingLocalBookmarks.length === 0) return;
    setImportingLocal(true);
    try {
      const imported = await importLocalBookmarksToFirestore(
        user.uid,
        pendingLocalBookmarks,
        bookmarkedIds
      );
      setBookmarks((prev) =>
        [...imported, ...prev].sort((a, b) => b.createdAtMs - a.createdAtMs)
      );
      clearLocalBilogBookmarks();
      setPendingLocalBookmarks([]);
      onNotify(
        'これすきを取り込みました',
        `この端末に保存されていた ${imported.length} 件の記事をCSM-IDアカウントに保存しました。`
      );
    } catch {
      onNotify(
        '取り込めませんでした',
        '端末の保存データをアカウントに同期できませんでした。'
      );
    } finally {
      setImportingLocal(false);
    }
  }, [user, pendingLocalBookmarks, bookmarkedIds, onNotify]);

  useEffect(() => {
    if (!activeSchedule || !activeSchedule.enabled) {
      setCountdown(null);
      return;
    }
    const targetMs = parseJstDateTimeMs(activeSchedule.publishDate, activeSchedule.publishTime);
    if (targetMs === null) {
      setCountdown(null);
      return;
    }
    const update = () => {
      setCountdown(formatRemainingCountdown(targetMs));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeSchedule]);

  const openEditor = () => {
    setForm(createEmptyScheduleForm(manualSchedule ?? activeSchedule));
    setErrors({});
    setEditing(true);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors = validateBilogScheduleForm(form);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    try {
      const saved = await saveBilogSchedule(form);
      onManualScheduleChange(saved);
      setEditing(false);
      onNotify(
        '次回予告を上書き保存しました',
        `${saved.publishDate} ${saved.publishTime} 更新予定「${saved.title}」を手動登録しました。公開5分前に接近放送が流れます。`
      );
    } catch {
      onNotify(
        '保存できませんでした',
        '次回予告の保存に失敗しました。管理者アカウントでログインしているかご確認ください。'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await clearBilogSchedule();
      onManualScheduleChange(null);
      setEditing(false);
      onNotify(
        '手動上書きを解除しました',
        '以後はTimeTree公開カレンダーの予定を自動で参照します。'
      );
    } catch {
      onNotify('削除できませんでした', '次回予告の削除に失敗しました。');
    } finally {
      setSaving(false);
    }
  };

  const detailBlocks = activeSchedule
    ? [activeSchedule.headline, activeSchedule.overview, activeSchedule.note]
        .map((v) => v?.trim() ?? '')
        .filter((v, idx, arr) => v.length > 0 && arr.indexOf(v) === idx)
    : [];

  return (
    <section className="space-y-6">
      <div className="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 csm-leaf border border-neutral-900/20 shadow-xs">
        <img
          src="/assets/aistudio/___________f93de22f.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="hidden sm:block absolute -right-10 -bottom-12 w-44 h-auto opacity-[0.06] pointer-events-none select-none"
        />
        <div className="flex items-center gap-4 relative z-10">
          <div className="p-2.5 bg-neutral-950 text-white csm-leaf-sm shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <img
                src="/assets/aistudio/bilog____3f7b0061.png"
                alt="Bilog バイログ"
                referrerPolicy="no-referrer"
                className="h-7 w-auto object-contain"
              />
              <span className="text-xs text-neutral-600">· 1番線 Webメディア / カレンダー</span>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
              {calendarOverview ||
                '毎週水曜18時更新 クリエイティブスタジオ眞凛の「ディスカバリー」&「ライク」WEBメディア'}
            </p>
          </div>
        </div>

        <a
          href={BILOG_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="relative z-10 inline-flex items-center justify-center gap-2 bg-neutral-950 hover:bg-neutral-800 text-white font-bold px-4 py-2.5 csm-leaf-sm text-xs transition-colors whitespace-nowrap shrink-0"
        >
          <span>Bilogへ</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Single Upcoming Preview Card with Details (Bilog Black Theme) */}
      <div className="bg-neutral-950 text-white border border-neutral-800 csm-leaf p-5 md:p-6 shadow-md space-y-5 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap text-xs">
              <span className="font-bold tracking-wider text-white">次回予告 · 1番線</span>
              {activeSchedule?.labelName && (
                <>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span className="text-neutral-200 font-medium">{activeSchedule.labelName}</span>
                </>
              )}
              {activeSchedule?.source && (
                <>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span className="text-neutral-400">
                    {activeSchedule.source === 'timetree'
                      ? 'TimeTreeカレンダー自動連動'
                      : '手動予告（上書き中）'}
                  </span>
                </>
              )}
              {countdown && (
                <>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span className="font-clock text-led-cyan text-glow-cyan tabular-nums">
                    {countdown}
                  </span>
                </>
              )}
            </div>

            {activeSchedule && activeSchedule.enabled ? (
              <h4 className="text-lg md:text-xl font-bold text-white leading-snug">
                {activeSchedule.title}
              </h4>
            ) : (
              <h4 className="text-sm md:text-base font-bold text-neutral-200">
                {loadingTimeTree
                  ? 'TimeTreeカレンダーから次回予定を確認中...'
                  : '公開予定の次回記事は見つかりませんでした'}
              </h4>
            )}

            {isBroadcasting && broadcastText && (
              <div className="pt-1 text-xs font-dot text-led-cyan text-glow-cyan">
                放送中：{broadcastText}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={isBroadcasting ? onStopBroadcast : onPlayApproach}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-neutral-200 text-neutral-950 px-3.5 py-2 csm-leaf-sm text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              {isBroadcasting ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span>停止</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>接近放送を試聴</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRefreshTimeTree}
              disabled={loadingTimeTree}
              aria-label="TimeTree予定を再取得"
              className="inline-flex items-center gap-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 px-3 py-2 csm-leaf-sm text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTimeTree ? 'animate-spin' : ''}`} />
              <span>同期</span>
            </button>

            {canEdit && !editing && (
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex items-center gap-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white px-3.5 py-2 csm-leaf-sm text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{manualSchedule ? '手動予告を編集' : '手動で上書き'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Detailed Preview Info */}
        {activeSchedule && activeSchedule.enabled ? (
          <div className="pt-4 border-t border-neutral-800/90 space-y-4">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <dt className="text-neutral-400">公開予定日時</dt>
                <dd className="text-sm font-bold text-white flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-4 h-4 text-neutral-300 shrink-0" />
                  <span>
                    {formatDateWithWeekday(activeSchedule.publishDate)}{' '}
                    <span className="font-clock">{activeSchedule.publishTime}</span>
                  </span>
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="text-neutral-400">接近放送の予定</dt>
                <dd className="text-sm text-neutral-200 tabular-nums">
                  公開5分前（
                  <span className="font-clock">
                    {(() => {
                      const ms = parseJstDateTimeMs(activeSchedule.publishDate, activeSchedule.publishTime);
                      if (ms === null) return '17:55';
                      return new Intl.DateTimeFormat('ja-JP', {
                        timeZone: 'Asia/Tokyo',
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                      }).format(new Date(ms - 5 * 60 * 1000));
                    })()}
                  </span>
                  {' '}頃）に自動案内
                </dd>
              </div>
            </dl>

            <div className="space-y-1.5 pt-3 border-t border-neutral-800/70">
              <div className="text-xs text-neutral-400">内容・詳細</div>
              {detailBlocks.length > 0 ? (
                <div className="space-y-2 text-sm text-neutral-100 leading-relaxed whitespace-pre-line">
                  {detailBlocks.map((text, idx) => (
                    <p key={idx}>{text}</p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-400">
                  詳細メモはまだ登録されていません。
                </p>
              )}
            </div>

            {(activeSchedule.url || activeSchedule.linkUrl) && (
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-bold">
                {activeSchedule.url && (
                  <a
                    href={activeSchedule.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-neutral-200 hover:text-white underline underline-offset-4"
                  >
                    <span>TimeTreeでこの予定を見る</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeSchedule.linkUrl && (
                  <a
                    href={activeSchedule.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-neutral-200 hover:text-white underline underline-offset-4"
                  >
                    <span>関連リンクを開く</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="pt-3 border-t border-neutral-800/90 text-xs text-neutral-400">
            TimeTree公開カレンダーに予定が登録されると、最新1件の予告詳細が自動で表示され、更新5分前に接近放送が流れます。
          </p>
        )}

        {canEdit && editing && (
          <form
            onSubmit={handleSave}
            noValidate
            className="pt-4 mt-4 border-t border-neutral-800 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">
                手動で次回予告を上書き（TimeTreeより優先されます）
              </span>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="編集を閉じる"
                className="text-neutral-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor="bilog-next-title" className="text-neutral-200 font-medium">
                  次回記事のタイトル <span className="text-red-400">*</span>
                </label>
                <span className="text-neutral-400 tabular-nums">
                  {form.title.length}/{BILOG_SCHEDULE_LIMITS.titleMax}
                </span>
              </div>
              <input
                id="bilog-next-title"
                type="text"
                maxLength={BILOG_SCHEDULE_LIMITS.titleMax}
                value={form.title}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, title: e.target.value }));
                  if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder="次に18:00公開する記事タイトル"
                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
              />
              {errors.title && <p className="text-red-400">{errors.title}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="bilog-next-date" className="block text-neutral-200 font-medium">
                  公開予定日（日本時間）
                </label>
                <input
                  id="bilog-next-date"
                  type="date"
                  value={form.publishDate}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, publishDate: e.target.value }));
                    if (errors.publishDate)
                      setErrors((prev) => ({ ...prev, publishDate: undefined }));
                  }}
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white"
                />
                {errors.publishDate && <p className="text-red-400">{errors.publishDate}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="bilog-next-time" className="block text-neutral-200 font-medium">
                  公開予定時刻（日本時間）
                </label>
                <input
                  id="bilog-next-time"
                  type="time"
                  value={form.publishTime}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, publishTime: e.target.value }));
                    if (errors.publishTime)
                      setErrors((prev) => ({ ...prev, publishTime: undefined }));
                  }}
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white"
                />
                {errors.publishTime && <p className="text-red-400">{errors.publishTime}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor="bilog-next-note" className="text-neutral-200 font-medium">
                  ひとこと案内（任意）
                </label>
                <span className="text-neutral-400 tabular-nums">
                  {form.note.length}/{BILOG_SCHEDULE_LIMITS.noteMax}
                </span>
              </div>
              <input
                id="bilog-next-note"
                type="text"
                maxLength={BILOG_SCHEDULE_LIMITS.noteMax}
                value={form.note}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, note: e.target.value }));
                  if (errors.note) setErrors((prev) => ({ ...prev, note: undefined }));
                }}
                placeholder="簡単な見どころや予告コメント"
                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
              />
              {errors.note && <p className="text-red-400">{errors.note}</p>}
            </div>

            <label className="inline-flex items-center gap-2 text-neutral-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="w-4 h-4 accent-white"
              />
              <span>公開5分前に接近放送を自動再生する</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-800">
              {manualSchedule ? (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300 font-bold px-2 py-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>上書きを解除</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-neutral-200 text-neutral-950 font-bold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? '保存中...' : '保存'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 pb-3">
          <div className="flex items-center gap-2" role="tablist" aria-label="Bilog記事の表示切り替え">
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === 'latest'}
              onClick={() => setFeedTab('latest')}
              className={`px-4 py-2 csm-leaf-sm text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                feedTab === 'latest'
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-900'
              }`}
            >
              最新記事
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === 'bookmarks'}
              onClick={() => setFeedTab('bookmarks')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 csm-leaf-sm text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                feedTab === 'bookmarks'
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-900'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${feedTab === 'bookmarks' ? 'fill-current' : ''}`} />
              <span>これすき</span>
              <span className="tabular-nums opacity-80">({bookmarks.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-neutral-600">
            {user ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <img
                    src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                    alt="CSM-ID"
                    referrerPolicy="no-referrer"
                    className="h-5 w-auto object-contain inline-block"
                  />
                  <span>で同期中</span>
                </span>
                {pendingLocalBookmarks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleImportLocalBookmarks()}
                    disabled={importingLocal}
                    className="inline-flex items-center gap-1 bg-neutral-950 hover:bg-neutral-800 text-white px-3 py-1.5 csm-leaf-sm text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <span>
                      {importingLocal
                        ? '取り込み中...'
                        : `端末の${pendingLocalBookmarks.length}件を取り込む`}
                    </span>
                  </button>
                )}
              </>
            ) : (
              <>
                <span>この端末に保存</span>
                <button
                  type="button"
                  onClick={() => void signInWithCsmId()}
                  className="inline-flex items-center gap-1 text-neutral-950 font-bold hover:underline cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>ログインして同期</span>
                </button>
              </>
            )}
          </div>
        </div>

        {feedTab === 'latest' ? (
          <WpArticleFeed
            title="最新記事"
            endpointBase={BILOG_URL}
            accent="black"
            perPage={6}
            searchable
            showThumbnails
            bookmarkedIds={bookmarkedIds}
            busyArticleId={busyArticleId}
            onToggleBookmark={(article) => void handleToggleBookmark(article)}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h4 className="text-sm font-bold text-slate-900">これすきした記事</h4>
              {bookmarks.length > 0 && (
                <div className="relative sm:w-60">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={bookmarkQuery}
                    onChange={(e) => setBookmarkQuery(e.target.value)}
                    placeholder="保存した記事を検索..."
                    aria-label="保存した記事を検索"
                    className="w-full bg-white border border-slate-200 csm-leaf-sm pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-neutral-950 transition-colors"
                  />
                </div>
              )}
            </div>

            {loadingBookmarks ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 border border-slate-200 csm-leaf h-56 animate-pulse"
                  />
                ))}
              </div>
            ) : bookmarks.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 csm-leaf p-8 text-center space-y-3">
                <p className="text-sm font-bold text-slate-800">
                  まだ「これすき」した記事はありません
                </p>
                <p className="text-xs text-slate-600">
                  最新記事カード左下の「これすき」ボタンを押すと、あとからいつでも見返せます。
                </p>
                <button
                  type="button"
                  onClick={() => setFeedTab('latest')}
                  className="inline-flex items-center gap-1.5 bg-neutral-950 hover:bg-neutral-800 text-white px-4 py-2 csm-leaf-sm text-xs font-bold cursor-pointer"
                >
                  <span>最新記事を見る</span>
                </button>
              </div>
            ) : filteredBookmarks.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 csm-leaf p-8 text-center">
                <p className="text-xs text-slate-600">該当する記事はありません。</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {filteredBookmarks.map((item) => {
                  const hasThumb =
                    item.thumbnailUrl && !failedBookmarkThumbs[item.articleId];
                  const busy = busyArticleId === item.articleId;
                  return (
                    <article
                      key={item.articleId}
                      className="group bg-white border border-slate-200 hover:border-neutral-900 csm-leaf overflow-hidden flex flex-col justify-between shadow-xs transition-colors"
                    >
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block flex-1"
                      >
                        <div className="aspect-[16/9] w-full overflow-hidden border-b border-slate-100 bg-neutral-100 flex items-center justify-center">
                          {hasThumb ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                              onError={() =>
                                setFailedBookmarkThumbs((prev) => ({
                                  ...prev,
                                  [item.articleId]: true,
                                }))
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
                        <div className="p-5 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                            {item.category && (
                              <>
                                <span className="font-bold text-neutral-950">
                                  {item.category}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="tabular-nums">{item.date}</span>
                          </div>
                          <h5 className="font-bold text-sm text-slate-900 group-hover:text-neutral-950 transition-colors leading-snug line-clamp-2">
                            {item.title}
                          </h5>
                          {item.excerpt && (
                            <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                              {item.excerpt}
                            </p>
                          )}
                        </div>
                      </a>
                      <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => void handleToggleBookmark(bookmarkToWpArticle(item))}
                          disabled={busy}
                          aria-pressed
                          aria-label="これすきを解除"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 csm-leaf-sm border bg-neutral-950 text-white border-neutral-950 hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Heart className="w-3.5 h-3.5 shrink-0 fill-current" />
                          <span>これすき</span>
                        </button>
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-neutral-950 hover:underline whitespace-nowrap shrink-0"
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
        )}
      </div>

      <div className="bg-white border border-neutral-900/20 csm-leaf overflow-hidden shadow-xs">
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-neutral-200 text-sm font-bold text-neutral-950">
          <Calendar className="w-4 h-4 text-neutral-950 shrink-0" />
          <span>公開カレンダー</span>
        </div>
        <div className="p-2 sm:p-4 bg-white">
          <iframe
            title="カレンダー"
            src={TIMETREE_EMBED_URL}
            className="w-full min-h-[700px] aspect-[680/720] border-0 block"
          />
        </div>
      </div>
    </section>
  );
}
