import { useCallback, useEffect, useState } from 'react';
import {
  Inbox,
  Mail,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { StudioFormDefinition } from '../lib/studioForms';
import {
  deleteSubmission,
  fetchAllSubmissions,
  formatReceiptCode,
  formatSubmissionDate,
  SUBMISSION_KIND_LABELS,
  SUBMISSION_STATUS_LABELS,
  updateSubmissionStatus,
  type StudioSubmission,
  type SubmissionKind,
  type SubmissionStatus,
} from '../lib/studioSubmissions';

interface SubmissionsInboxProps {
  forms: StudioFormDefinition[];
  refreshToken: number;
  onNotify: (title: string, message: string) => void;
}

type FilterKind = 'all' | SubmissionKind;

const STATUS_ORDER: readonly SubmissionStatus[] = ['new', 'read', 'replied', 'archived'];

export function SubmissionsInbox({ forms, refreshToken, onNotify }: SubmissionsInboxProps) {
  const [items, setItems] = useState<StudioSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [filterFormId, setFilterFormId] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchAllSubmissions();
      setItems(rows);
    } catch {
      onNotify('読み込みエラー', '受信ボックスを取得できませんでした。');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadItems();
  }, [loadItems, refreshToken]);

  const handleStatusChange = async (id: string, nextStatus: SubmissionStatus) => {
    setBusyId(id);
    try {
      await updateSubmissionStatus(id, nextStatus);
      setItems((prev) =>
        prev.map((row) =>
          row.id === id ? { ...row, status: nextStatus, updatedAtMs: Date.now() } : row
        )
      );
    } catch {
      onNotify('更新エラー', 'ステータスの更新に失敗しました。');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await deleteSubmission(id);
      setItems((prev) => prev.filter((row) => row.id !== id));
      setConfirmDeleteId(null);
      onNotify('削除しました', '受信データ（個人情報含む）を削除しました。');
    } catch {
      onNotify('削除エラー', '削除に失敗しました。');
    } finally {
      setBusyId(null);
    }
  };

  const formTitleById = new Map<string, string>(forms.map((f) => [f.id, f.title]));

  const filtered = items.filter((row) => {
    if (filterKind !== 'all' && row.kind !== filterKind) return false;
    if (filterFormId !== 'all' && row.formId !== filterFormId) return false;
    return true;
  });
  const unreadCount = items.filter((row) => row.status === 'new').length;

  return (
    <div className="bg-white border-2 border-slate-900/15 csm-leaf p-5 sm:p-6 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Inbox className="w-4 h-4 text-sky-700" />
          <h4 className="font-bold text-sm text-slate-900">
            受信ボックス（管理者専用）
          </h4>
          {unreadCount > 0 && (
            <span className="text-[11px] font-bold bg-sky-600 text-white px-2 py-0.5 rounded-xs">
              新着 {unreadCount}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadItems()}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-sky-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-1.5 csm-leaf-sm cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>更新</span>
        </button>
      </div>

      {/* Kind & Campaign Form Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `すべて (${items.length})` },
              {
                id: 'message',
                label: `メッセージ (${items.filter((r) => r.kind === 'message').length})`,
              },
              {
                id: 'inquiry',
                label: `お問い合わせ (${items.filter((r) => r.kind === 'inquiry').length})`,
              },
              {
                id: 'present',
                label: `プレゼント (${items.filter((r) => r.kind === 'present').length})`,
              },
            ] as { id: FilterKind; label: string }[]
          ).map((tab) => {
            const active = filterKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterKind(tab.id)}
                className={`px-3 py-1.5 text-xs font-bold border csm-leaf-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-csm-cyan'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {forms.length > 0 && (
          <select
            aria-label="企画フォームで絞り込み"
            value={filterFormId}
            onChange={(e) => setFilterFormId(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-csm-cyan max-w-full"
          >
            <option value="all">すべての企画・窓口</option>
            {forms.map((form) => {
              const count = items.filter((r) => r.formId === form.id).length;
              return (
                <option key={form.id} value={form.id}>
                  {form.title} ({count})
                </option>
              );
            })}
          </select>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 py-4 text-center">受信データを読み込み中...</p>
      ) : filtered.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center">該当する受信データはありません。</p>
      ) : (
        <ul className="space-y-3">
          {filtered.map((row) => {
            const busy = busyId === row.id;
            return (
              <li
                key={row.id}
                className="border border-slate-200 csm-leaf-sm p-4 space-y-2.5 bg-slate-50/50"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[11px] font-bold border px-2 py-0.5 rounded-xs ${SUBMISSION_KIND_LABELS[row.kind].badgeClass}`}
                    >
                      {SUBMISSION_KIND_LABELS[row.kind].label}
                    </span>
                    <span
                      className={`text-[11px] font-bold border px-2 py-0.5 rounded-xs ${SUBMISSION_STATUS_LABELS[row.status].badgeClass}`}
                    >
                      {SUBMISSION_STATUS_LABELS[row.status].label}
                    </span>
                    <span className="text-[11px] font-clock text-slate-500">
                      #{formatReceiptCode(row.id)}
                    </span>
                    {row.csmIdCode && (
                      <span className="text-[11px] font-clock text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-xs">
                        {row.csmIdCode}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {formatSubmissionDate(row.createdAtMs)}
                  </span>
                </div>

                <div className="text-xs space-y-1">
                  <div className="font-bold text-slate-900">
                    {row.name}
                    {row.email && (
                      <span className="font-normal text-slate-600 ml-2">({row.email})</span>
                    )}
                  </div>
                  {row.formId && formTitleById.has(row.formId) && (
                    <div className="text-sky-800 font-bold">
                      フォーム：{formTitleById.get(row.formId)}
                    </div>
                  )}
                  {row.subject && row.subject !== formTitleById.get(row.formId) && (
                    <div className="text-slate-800 font-bold">件名：{row.subject}</div>
                  )}
                  {row.keyword && (
                    <div className="text-amber-900">合言葉：{row.keyword}</div>
                  )}
                  {row.address && (
                    <div className="text-slate-700 bg-white border border-slate-200 rounded-xs px-2.5 py-1.5">
                      お届け先：{row.address}
                    </div>
                  )}
                  <p className="text-slate-700 whitespace-pre-wrap leading-relaxed bg-white border border-slate-200 rounded-xs p-2.5">
                    {row.body}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_ORDER.map((statusOption) => (
                      <button
                        key={statusOption}
                        type="button"
                        disabled={busy || row.status === statusOption}
                        onClick={() => void handleStatusChange(row.id, statusOption)}
                        className={`text-[11px] font-bold px-2 py-1 border rounded-xs transition-colors cursor-pointer disabled:cursor-default ${
                          row.status === statusOption
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-sky-400'
                        }`}
                      >
                        {SUBMISSION_STATUS_LABELS[statusOption].label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {row.email && (
                      <a
                        href={`mailto:${row.email}?subject=${encodeURIComponent(
                          `Re: 【CSM-Hub】${row.subject || SUBMISSION_KIND_LABELS[row.kind].label}`
                        )}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline"
                      >
                        <Mail className="w-3 h-3" />
                        <span>返信</span>
                      </a>
                    )}
                    {confirmDeleteId === row.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(row.id)}
                          className="text-[11px] font-bold bg-rose-600 text-white px-2 py-1 rounded-xs cursor-pointer"
                        >
                          削除確定
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] font-bold bg-white border border-slate-200 text-slate-600 px-2 py-1 rounded-xs cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(row.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>削除</span>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
