import { useState, type FormEvent } from 'react';
import {
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  Gift,
  Heart,
  Mail,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildFormShareUrl,
  createStudioForm,
  deleteStudioForm,
  STUDIO_FORM_LIMITS,
  toggleStudioFormOpen,
  updateStudioForm,
  validateStudioFormInput,
  type StudioFormDefinition,
  type StudioFormInput,
} from '../lib/studioForms';
import { SUBMISSION_KIND_LABELS, type SubmissionKind } from '../lib/studioSubmissions';

interface FormManagerPanelProps {
  adminUid: string;
  customForms: StudioFormDefinition[];
  onFormsChanged: () => void;
  onSelectFormForPreview: (formId: string) => void;
  onNotify: (title: string, message: string) => void;
}

const DEFAULT_DRAFT: StudioFormInput = {
  title: '',
  kind: 'present',
  description: '',
  deadlineText: '',
  bodyLabel: '応募コメント・ひとこと',
  bodyPlaceholder: '応募のひとことや感想をご記入ください',
  askKeyword: false,
  keywordLabel: '合言葉・キーワード',
  askAddress: false,
  requireEmail: true,
  isOpen: true,
  sortOrder: 10,
};

function renderKindIcon(kind: SubmissionKind) {
  if (kind === 'message') return <Heart className="w-3.5 h-3.5" />;
  if (kind === 'present') return <Gift className="w-3.5 h-3.5" />;
  return <Mail className="w-3.5 h-3.5" />;
}

function getKindDefaults(kind: SubmissionKind): Pick<StudioFormInput, 'bodyLabel' | 'bodyPlaceholder' | 'askKeyword' | 'askAddress' | 'requireEmail'> {
  if (kind === 'message') {
    return {
      bodyLabel: 'メッセージ本文',
      bodyPlaceholder: '感想や応援メッセージなどをご自由にどうぞ',
      askKeyword: false,
      askAddress: false,
      requireEmail: false,
    };
  }
  if (kind === 'present') {
    return {
      bodyLabel: '応募コメント・ひとこと',
      bodyPlaceholder: '応募のひとことや希望賞品などをご記入ください',
      askKeyword: true,
      askAddress: false,
      requireEmail: true,
    };
  }
  return {
    bodyLabel: 'ご用件・内容',
    bodyPlaceholder: 'ご用件の詳細をご記入ください',
    askKeyword: false,
    askAddress: false,
    requireEmail: true,
  };
}

export function FormManagerPanel({
  adminUid,
  customForms,
  onFormsChanged,
  onSelectFormForPreview,
  onNotify,
}: FormManagerPanelProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<StudioFormInput>(DEFAULT_DRAFT);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openCreateEditor = () => {
    setEditingId(null);
    setDraft(DEFAULT_DRAFT);
    setErrorMsg(null);
    setEditorOpen(true);
  };

  const openEditEditor = (form: StudioFormDefinition) => {
    setEditingId(form.id);
    setDraft({
      title: form.title,
      kind: form.kind,
      description: form.description,
      deadlineText: form.deadlineText,
      bodyLabel: form.bodyLabel,
      bodyPlaceholder: form.bodyPlaceholder,
      askKeyword: form.askKeyword,
      keywordLabel: form.keywordLabel || '合言葉・キーワード',
      askAddress: form.askAddress,
      requireEmail: form.requireEmail,
      isOpen: form.isOpen,
      sortOrder: form.sortOrder,
    });
    setErrorMsg(null);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingId(null);
    setErrorMsg(null);
  };

  const handleKindChange = (nextKind: SubmissionKind) => {
    if (editingId) {
      setDraft((prev) => ({ ...prev, kind: nextKind }));
      return;
    }
    const preset = getKindDefaults(nextKind);
    setDraft((prev) => ({ ...prev, kind: nextKind, ...preset }));
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const err = validateStudioFormInput(draft);
    if (err) {
      setErrorMsg(err);
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateStudioForm(editingId, draft);
        onNotify('企画フォームを更新しました', `「${draft.title.trim()}」の設定を保存しました。`);
      } else {
        const created = await createStudioForm(adminUid, draft);
        onNotify('企画フォームを作成しました', `「${created.title}」を追加しました。共有リンクから直接開けます。`);
      }
      closeEditor();
      onFormsChanged();
    } catch {
      setErrorMsg('保存に失敗しました。入力内容と権限をご確認ください。');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOpen = async (form: StudioFormDefinition) => {
    setBusyId(form.id);
    try {
      await toggleStudioFormOpen(form.id, !form.isOpen);
      onFormsChanged();
      onNotify(
        !form.isOpen ? '受付を開始しました' : '受付を終了しました',
        `「${form.title}」を${!form.isOpen ? '公開（受付中）' : '非公開（受付終了）'}に切り替えました。`
      );
    } catch {
      onNotify('更新エラー', '公開状態の切り替えに失敗しました。');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (form: StudioFormDefinition) => {
    setBusyId(form.id);
    try {
      await deleteStudioForm(form.id);
      setConfirmDeleteId(null);
      onFormsChanged();
      onNotify('削除しました', `企画フォーム「${form.title}」を削除しました（既存の受信データは残ります）。`);
    } catch {
      onNotify('削除エラー', '企画フォームの削除に失敗しました。');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyShareUrl = async (form: StudioFormDefinition) => {
    const url = buildFormShareUrl(form.id);
    try {
      await navigator.clipboard.writeText(url);
      onNotify('直リンクをコピーしました', `${form.title} の専用URLをコピーしました：${url}`);
    } catch {
      onNotify('専用フォームURL', url);
    }
  };

  return (
    <div className="bg-white border-2 border-slate-900/15 csm-leaf p-5 sm:p-6 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <FilePlus2 className="w-4 h-4 text-sky-700" />
          <h4 className="font-bold text-sm text-slate-900">
            企画フォーム管理（管理者専用）
          </h4>
        </div>
        {!editorOpen && (
          <button
            type="button"
            onClick={openCreateEditor}
            className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 csm-leaf-sm text-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>企画フォームを追加</span>
          </button>
        )}
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        プレゼント企画や意見募集など、企画ごとに専用フォームを作成できます。作成すると上のフォーム一覧にカードとして並び、専用リンク（<code className="font-mono bg-slate-100 px-1 rounded-xs">?form=...</code>）を Bilog や X に直接貼れます。
      </p>

      {editorOpen && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-slate-50 border border-csm-cyan/40 csm-leaf-sm p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200">
            <span className="font-bold text-slate-900">
              {editingId ? '企画フォームを編集' : '新しい企画フォームを作成'}
            </span>
            <button
              type="button"
              onClick={closeEditor}
              aria-label="閉じる"
              className="text-slate-400 hover:text-slate-800 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="mgr-form-title" className="block font-bold text-slate-700">
                企画名・フォーム名 <span className="text-rose-600">*</span>
              </label>
              <input
                id="mgr-form-title"
                type="text"
                required
                maxLength={STUDIO_FORM_LIMITS.titleMax}
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="例：開通記念プレゼント企画"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="mgr-form-kind" className="block font-bold text-slate-700">
                カテゴリ
              </label>
              <select
                id="mgr-form-kind"
                value={draft.kind}
                onChange={(e) => handleKindChange(e.target.value as SubmissionKind)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              >
                <option value="present">プレゼント応募</option>
                <option value="message">募集・メッセージ</option>
                <option value="inquiry">個別窓口・相談</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="mgr-form-desc" className="block font-bold text-slate-700">
              説明・応募要項
            </label>
            <textarea
              id="mgr-form-desc"
              rows={2}
              maxLength={STUDIO_FORM_LIMITS.descriptionMax}
              value={draft.description}
              onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="賞品内容・参加条件・注意事項など"
              className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="mgr-form-deadline" className="block font-bold text-slate-700">
                締切・受付期間 <span className="text-slate-400 font-normal">（任意）</span>
              </label>
              <input
                id="mgr-form-deadline"
                type="text"
                maxLength={STUDIO_FORM_LIMITS.deadlineTextMax}
                value={draft.deadlineText}
                onChange={(e) => setDraft((prev) => ({ ...prev, deadlineText: e.target.value }))}
                placeholder="例：2027/01/31 23:59まで"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="mgr-form-order" className="block font-bold text-slate-700">
                表示順（小さい順）
              </label>
              <input
                id="mgr-form-order"
                type="number"
                min={STUDIO_FORM_LIMITS.sortOrderMin}
                max={STUDIO_FORM_LIMITS.sortOrderMax}
                value={draft.sortOrder}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, sortOrder: Number(e.target.value) || 0 }))
                }
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="mgr-form-body-label" className="block font-bold text-slate-700">
                本文欄の質問タイトル <span className="text-rose-600">*</span>
              </label>
              <input
                id="mgr-form-body-label"
                type="text"
                required
                maxLength={STUDIO_FORM_LIMITS.bodyLabelMax}
                value={draft.bodyLabel}
                onChange={(e) => setDraft((prev) => ({ ...prev, bodyLabel: e.target.value }))}
                placeholder="例：応募コメント・好きな記事"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="mgr-form-body-ph" className="block font-bold text-slate-700">
                本文欄の入力例 <span className="text-slate-400 font-normal">（任意）</span>
              </label>
              <input
                id="mgr-form-body-ph"
                type="text"
                maxLength={STUDIO_FORM_LIMITS.bodyPlaceholderMax}
                value={draft.bodyPlaceholder}
                onChange={(e) => setDraft((prev) => ({ ...prev, bodyPlaceholder: e.target.value }))}
                placeholder="例：ひとことメッセージをどうぞ"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireEmail}
                onChange={(e) => setDraft((prev) => ({ ...prev, requireEmail: e.target.checked }))}
                className="accent-sky-600"
              />
              <span className="font-bold text-slate-700">メール必須</span>
            </label>
            <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.askKeyword}
                onChange={(e) => setDraft((prev) => ({ ...prev, askKeyword: e.target.checked }))}
                className="accent-sky-600"
              />
              <span className="font-bold text-slate-700">合言葉欄あり</span>
            </label>
            <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.askAddress}
                onChange={(e) => setDraft((prev) => ({ ...prev, askAddress: e.target.checked }))}
                className="accent-sky-600"
              />
              <span className="font-bold text-slate-700">お届け先欄</span>
            </label>
            <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isOpen}
                onChange={(e) => setDraft((prev) => ({ ...prev, isOpen: e.target.checked }))}
                className="accent-sky-600"
              />
              <span className="font-bold text-slate-700">すぐ公開する</span>
            </label>
          </div>

          {draft.askKeyword && (
            <div className="space-y-1">
              <label htmlFor="mgr-form-kw-label" className="block font-bold text-slate-700">
                合言葉欄の質問ラベル
              </label>
              <input
                id="mgr-form-kw-label"
                type="text"
                maxLength={STUDIO_FORM_LIMITS.keywordLabelMax}
                value={draft.keywordLabel}
                onChange={(e) => setDraft((prev) => ({ ...prev, keywordLabel: e.target.value }))}
                placeholder="例：合言葉・クイズの答え"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-csm-cyan"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="bg-csm-cyan hover:bg-sky-500 disabled:opacity-60 text-slate-950 font-bold px-4 py-2 csm-leaf-sm cursor-pointer"
            >
              {saving ? '保存中...' : editingId ? '変更を保存' : 'フォームを作成'}
            </button>
            <button
              type="button"
              onClick={closeEditor}
              className="bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold px-4 py-2 csm-leaf-sm cursor-pointer"
            >
              キャンセル
            </button>
          </div>
        </form>
      )}

      {customForms.length === 0 ? (
        <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 csm-leaf-sm p-4 text-center">
          まだ個別の企画フォームは登録されていません（常設の「応援メッセージ」「お問い合わせ」はいつでも使えます）。
        </p>
      ) : (
        <ul className="space-y-2.5">
          {customForms.map((form) => {
            const busy = busyId === form.id;
            return (
              <li
                key={form.id}
                className="border border-slate-200 csm-leaf-sm p-3.5 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold border px-1.5 py-0.5 rounded-xs ${SUBMISSION_KIND_LABELS[form.kind].badgeClass}`}
                    >
                      {renderKindIcon(form.kind)}
                      {SUBMISSION_KIND_LABELS[form.kind].shortLabel}
                    </span>
                    <span
                      className={`text-[11px] font-bold border px-1.5 py-0.5 rounded-xs ${
                        form.isOpen
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-neutral-100 text-neutral-500 border-neutral-300'
                      }`}
                    >
                      {form.isOpen ? '受付中' : '非公開 / 終了'}
                    </span>
                    {form.deadlineText && (
                      <span className="text-[11px] text-slate-500">{form.deadlineText}</span>
                    )}
                  </div>
                  <div className="font-bold text-sm text-slate-900 truncate">{form.title}</div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectFormForPreview(form.id)}
                    className="text-[11px] font-bold bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xs cursor-pointer"
                  >
                    開く
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareUrl(form)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold bg-white hover:bg-slate-100 border border-slate-200 text-sky-700 px-2.5 py-1.5 rounded-xs cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>URL</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleOpen(form)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xs cursor-pointer"
                  >
                    {form.isOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{form.isOpen ? '終了' : '公開'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditEditor(form)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xs cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>編集</span>
                  </button>
                  {confirmDeleteId === form.id ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(form)}
                        className="text-[11px] font-bold bg-rose-600 text-white px-2.5 py-1.5 rounded-xs cursor-pointer"
                      >
                        削除確定
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[11px] font-bold bg-white border border-slate-200 text-slate-600 px-2 py-1.5 rounded-xs cursor-pointer"
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(form.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold bg-white hover:bg-rose-50 border border-slate-200 text-rose-600 px-2.5 py-1.5 rounded-xs cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
