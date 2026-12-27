import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Gift,
  Heart,
  History,
  LogIn,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useCsmAuth } from '../contexts/CsmAuthContext';
import type { LegalDocId } from '../lib/legalDocuments';
import {
  buildFormShareUrl,
  type StudioFormDefinition,
} from '../lib/studioForms';
import {
  createStudioSubmission,
  fetchMySubmissions,
  formatReceiptCode,
  formatSubmissionDate,
  SUBMISSION_KIND_LABELS,
  SUBMISSION_LIMITS,
  SUBMISSION_STATUS_LABELS,
  validateSubmissionInput,
  type StudioSubmission,
  type SubmissionKind,
} from '../lib/studioSubmissions';
import { TurnstileWidget } from './TurnstileWidget';

const STUDIO_EMAIL = 'info@csmarin.com';
const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim();
const SUBMIT_COOLDOWN_MS = 15_000;

interface StudioFormPanelProps {
  forms: StudioFormDefinition[];
  loadingForms: boolean;
  selectedFormId: string | null;
  onSelectForm: (formId: string | null) => void;
  onActionSound: () => void;
  onNotify: (title: string, message: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
  onSubmitted?: (submission: StudioSubmission) => void;
}

function renderKindIcon(kind: SubmissionKind, className = 'w-4 h-4') {
  if (kind === 'message') return <Heart className={className} />;
  if (kind === 'present') return <Gift className={className} />;
  return <Mail className={className} />;
}

export function StudioFormPanel({
  forms,
  loadingForms,
  selectedFormId,
  onSelectForm,
  onActionSound,
  onNotify,
  onOpenLegal,
  onSubmitted,
}: StudioFormPanelProps) {
  const { authReady, user, profile, privateInfo, busy: authBusy, signInWithCsmId } = useCsmAuth();

  const selectedForm = selectedFormId
    ? forms.find((f) => f.id === selectedFormId) ?? null
    : null;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [keyword, setKeyword] = useState('');
  const [address, setAddress] = useState('');
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileLoadError, setTurnstileLoadError] = useState(false);

  const lastSentAtRef = useRef<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<StudioSubmission | null>(null);

  const [myHistory, setMyHistory] = useState<StudioSubmission[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const handleTurnstileToken = useCallback((token: string | null) => {
    setTurnstileToken(token);
    if (token) setTurnstileLoadError(false);
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileLoadError(true);
  }, []);

  // Autofill name/email from CSM-ID when signed in and fields are still blank
  useEffect(() => {
    if (!user) return;
    setName((prev) => prev || profile?.displayName || user.displayName || '');
    setEmail((prev) => prev || privateInfo?.email || user.email || '');
  }, [user, profile?.displayName, privateInfo?.email]);

  // Clear transient form inputs when switching between campaign forms
  useEffect(() => {
    setSubject('');
    setBody('');
    setKeyword('');
    setAddress('');
    setErrorMsg(null);
    setLastSubmitted(null);
  }, [selectedFormId]);

  const loadMyHistory = useCallback(async () => {
    if (!user) {
      setMyHistory([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const rows = await fetchMySubmissions(user.uid);
      setMyHistory(rows);
    } catch {
      // Keep UI usable even if history fetch fails
    } finally {
      setLoadingHistory(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady || !user || !showHistory) return;
    void loadMyHistory();
  }, [authReady, user, showHistory, loadMyHistory]);

  const handlePickForm = (formId: string) => {
    onActionSound();
    onSelectForm(formId);
  };

  const handleBackToList = () => {
    onActionSound();
    onSelectForm(null);
  };

  const handleCopyLink = async (form: StudioFormDefinition) => {
    onActionSound();
    const url = buildFormShareUrl(form.id);
    try {
      await navigator.clipboard.writeText(url);
      onNotify('リンクをコピーしました', `「${form.title}」の専用URLをコピーしました。`);
    } catch {
      onNotify('専用フォームURL', url);
    }
  };

  const handleMailtoFallback = (form: StudioFormDefinition) => {
    onActionSound();
    const resolvedSubject = form.askSubject ? subject.trim() || form.title : form.title;
    const mailSubject = encodeURIComponent(`【CSM-Hub】${resolvedSubject}`);
    const lines = [
      `フォーム: ${form.title}`,
      `お名前: ${name.trim()}`,
      email.trim() ? `返信先メール: ${email.trim()}` : '',
      form.askSubject && subject.trim() ? `件名: ${subject.trim()}` : '',
      form.askKeyword && keyword.trim()
        ? `${form.keywordLabel || '合言葉'}: ${keyword.trim()}`
        : '',
      form.askAddress && address.trim() ? `お届け先: ${address.trim()}` : '',
      profile?.csmIdCode ? `CSM-ID: ${profile.csmIdCode}` : '',
      '',
      body.trim(),
    ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');

    window.location.href = `mailto:${STUDIO_EMAIL}?subject=${mailSubject}&body=${encodeURIComponent(
      lines.join('\n')
    )}`;
    onNotify(
      'メールアプリを開きます',
      `宛先 ${STUDIO_EMAIL} への入力内容を準備しました。起動しない場合はメールアドレスから直接お送りください。`
    );
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>, form: StudioFormDefinition) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!form.isOpen) {
      setErrorMsg('この企画フォームは現在受付を終了しています。');
      return;
    }

    if (!user) {
      setErrorMsg(
        '直接送信にはCSM-IDログインが必要です。ログインせずに送る場合は「メールアプリで送信」をご利用ください。'
      );
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('メール認証済みのGoogleアカウント（CSM-ID）でログインしてください。');
      return;
    }

    // Silent honeypot trap for automated spam bots
    if (honeypot.trim() !== '') {
      setSubject('');
      setBody('');
      setKeyword('');
      setAddress('');
      return;
    }

    const elapsed = Date.now() - lastSentAtRef.current;
    if (lastSentAtRef.current > 0 && elapsed < SUBMIT_COOLDOWN_MS) {
      const remainSec = Math.ceil((SUBMIT_COOLDOWN_MS - elapsed) / 1000);
      setErrorMsg(`連続送信を防ぐため、あと${remainSec}秒ほど待ってからもう一度お試しください。`);
      return;
    }

    const resolvedSubject = form.askSubject ? subject : form.title;

    const input = {
      formId: form.id,
      kind: form.kind,
      name,
      email,
      subject: resolvedSubject,
      body,
      keyword: form.askKeyword ? keyword : '',
      address: form.askAddress ? address : '',
      agreedToPolicy,
    };

    const validationError = validateSubmissionInput(input, {
      requireEmail: form.requireEmail,
      requireSubject: form.askSubject,
      keepKeyword: form.askKeyword,
      keepAddress: form.askAddress,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrorMsg('送信前の確認（Cloudflare Turnstile）を完了してください。');
      return;
    }

    setSubmitting(true);
    try {
      if (TURNSTILE_SITE_KEY && turnstileToken) {
        let verifyOk = false;
        try {
          const verifyRes = await fetch('/api/verify-turnstile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: turnstileToken }),
          });
          const verifyJson = (await verifyRes.json().catch(() => null)) as { ok?: boolean } | null;
          verifyOk = verifyRes.ok && verifyJson?.ok === true;
        } catch {
          verifyOk = false;
        }
        if (!verifyOk) {
          setTurnstileResetKey((prev) => prev + 1);
          setErrorMsg(
            '送信前の確認に失敗しました。もう一度認証を完了していただくか、メールアプリから直接お送りください。'
          );
          return;
        }
      }

      onActionSound();
      const created = await createStudioSubmission(user.uid, profile?.csmIdCode, input, {
        keepKeyword: form.askKeyword,
        keepAddress: form.askAddress,
      });
      lastSentAtRef.current = Date.now();
      setLastSubmitted(created);
      setSubject('');
      setBody('');
      setKeyword('');
      setAddress('');
      setMyHistory((prev) => [created, ...prev]);
      if (TURNSTILE_SITE_KEY) {
        setTurnstileResetKey((prev) => prev + 1);
      }
      onSubmitted?.(created);
      onNotify(
        `「${form.title}」を受け付けました`,
        `受付番号: ${formatReceiptCode(created.id)}。お送りいただきありがとうございます。`
      );
    } catch {
      if (TURNSTILE_SITE_KEY) {
        setTurnstileResetKey((prev) => prev + 1);
      }
      setErrorMsg(
        '送信に失敗しました。時間をおいて再度お試しいただくか、メールアプリから直接お送りください。'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-csm-cyan/30 csm-leaf p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-sky-700" />
          <h4 className="font-bold text-sm text-slate-900">
            {selectedForm ? selectedForm.title : '受付中のフォーム一覧'}
          </h4>
        </div>
        <a
          href={`mailto:${STUDIO_EMAIL}`}
          className="text-xs font-medium text-sky-700 hover:underline break-all"
        >
          {STUDIO_EMAIL}
        </a>
      </div>

      {/* Step 1: Select a form / campaign */}
      {!selectedForm ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-600 leading-relaxed">
            ご希望の企画やご用件のフォームを選択して入力してください。
          </p>

          {selectedFormId && !loadingForms && (
            <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 csm-leaf-sm px-3 py-2">
              指定されたフォームは現在受付を終了しているか、見つかりませんでした。下の受付中フォームからお選びください。
            </p>
          )}

          {loadingForms ? (
            <p className="text-xs text-slate-500 py-4 text-center">フォーム一覧を読み込み中...</p>
          ) : (
            <div className="space-y-2.5">
              {forms.map((form) => {
                const kindMeta = SUBMISSION_KIND_LABELS[form.kind];
                return (
                  <button
                    key={form.id}
                    type="button"
                    onClick={() => handlePickForm(form.id)}
                    className={`w-full text-left border-2 csm-leaf-sm p-4 transition-colors cursor-pointer group ${
                      form.isOpen
                        ? form.kind === 'present'
                          ? 'bg-amber-50/55 border-amber-300 hover:border-amber-500 hover:bg-amber-50'
                          : form.kind === 'message'
                            ? 'bg-csm-cyan-soft/45 border-csm-cyan/45 hover:border-csm-cyan hover:bg-csm-cyan-soft/75'
                            : 'bg-white border-slate-200 hover:border-slate-800 hover:bg-slate-50'
                        : 'bg-neutral-50 border-neutral-200 hover:border-neutral-400 opacity-80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold border px-1.5 py-0.5 rounded-xs ${kindMeta.badgeClass}`}
                          >
                            {renderKindIcon(form.kind, 'w-3 h-3')}
                            {kindMeta.shortLabel}
                          </span>
                          {!form.isOpen ? (
                            <span className="text-[11px] font-bold bg-neutral-200 text-neutral-600 px-1.5 py-0.5 rounded-xs">
                              受付終了（管理者表示）
                            </span>
                          ) : form.deadlineText ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                              <CalendarClock className="w-3 h-3 shrink-0" />
                              {form.deadlineText}
                            </span>
                          ) : null}
                        </div>

                        <div className="font-bold text-sm text-slate-900 leading-snug">
                          {form.title}
                        </div>

                        {form.description && (
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {form.description}
                          </p>
                        )}
                      </div>

                      <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-slate-900 transition-colors shrink-0 mt-1" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Step 2: Dedicated form input for the chosen campaign / purpose */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBackToList}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-sky-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-1.5 csm-leaf-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>フォーム一覧に戻る</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyLink(selectedForm)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>このフォームのリンクをコピー</span>
            </button>
          </div>

          <div className="bg-slate-50 border border-slate-200 csm-leaf-sm p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold border px-1.5 py-0.5 rounded-xs ${SUBMISSION_KIND_LABELS[selectedForm.kind].badgeClass}`}
              >
                {renderKindIcon(selectedForm.kind, 'w-3 h-3')}
                {SUBMISSION_KIND_LABELS[selectedForm.kind].shortLabel}
              </span>
              {!selectedForm.isOpen ? (
                <span className="text-[11px] font-bold bg-neutral-200 text-neutral-700 px-1.5 py-0.5 rounded-xs">
                  受付終了
                </span>
              ) : selectedForm.deadlineText ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                  <CalendarClock className="w-3 h-3 shrink-0" />
                  {selectedForm.deadlineText}
                </span>
              ) : null}
            </div>
            {selectedForm.description && (
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                {selectedForm.description}
              </p>
            )}
          </div>

          {/* Receipt Confirmation Banner */}
          {lastSubmitted && (
            <div className="bg-emerald-50 border border-emerald-300 csm-leaf-sm p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>「{selectedForm.title}」を受け付けました</span>
              </div>
              <p className="text-xs text-emerald-900/80">
                受付番号：
                <span className="font-clock font-bold bg-white border border-emerald-200 px-1.5 py-0.5 rounded-xs">
                  {formatReceiptCode(lastSubmitted.id)}
                </span>
              </p>
            </div>
          )}

          {/* Login Guidance for Direct Submit */}
          {authReady && !user && (
            <div className="bg-csm-cyan-soft/45 border border-csm-cyan/40 csm-leaf-sm p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-700 leading-relaxed">
                <strong>CSM-ID でログイン</strong>すると、この画面からそのまま送信・履歴確認できます（ログインなしでもメールアプリで送れます）。
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithCsmId()}
                className="inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold px-3.5 py-2 csm-leaf-sm text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>CSM-ID ログイン</span>
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e, selectedForm)} className="space-y-4 text-xs">
            {/* Honeypot field for spam bots */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="studio-form-name" className="block text-slate-700 font-bold">
                  {selectedForm.kind === 'message' ? 'ニックネーム / お名前' : 'お名前'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="studio-form-name"
                  type="text"
                  required
                  maxLength={SUBMISSION_LIMITS.nameMax}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={selectedForm.kind === 'message' ? '例：やまぐち旅人' : 'お名前'}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="studio-form-email" className="block text-slate-700 font-bold">
                  メールアドレス{' '}
                  {selectedForm.requireEmail ? (
                    <span className="text-rose-600">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal">（任意）</span>
                  )}
                </label>
                <input
                  id="studio-form-email"
                  type="email"
                  required={selectedForm.requireEmail}
                  maxLength={SUBMISSION_LIMITS.emailMax}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="info@example.com"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
                />
              </div>
            </div>

            {selectedForm.askSubject && (
              <div className="space-y-1.5">
                <label htmlFor="studio-form-subject" className="block text-slate-700 font-bold">
                  件名 <span className="text-rose-600">*</span>
                </label>
                <input
                  id="studio-form-subject"
                  type="text"
                  required
                  maxLength={SUBMISSION_LIMITS.subjectMax}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="例：コラボ・制作のご相談"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
                />
              </div>
            )}

            {(selectedForm.askKeyword || selectedForm.askAddress) && (
              <div
                className={`grid grid-cols-1 ${
                  selectedForm.askKeyword && selectedForm.askAddress ? 'sm:grid-cols-2' : ''
                } gap-3`}
              >
                {selectedForm.askKeyword && (
                  <div className="space-y-1.5">
                    <label htmlFor="studio-form-keyword" className="block text-slate-700 font-bold">
                      {selectedForm.keywordLabel || '合言葉・キーワード'}{' '}
                      <span className="text-slate-400 font-normal">（任意）</span>
                    </label>
                    <input
                      id="studio-form-keyword"
                      type="text"
                      maxLength={SUBMISSION_LIMITS.keywordMax}
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="企画で指定されたキーワード"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
                    />
                  </div>
                )}

                {selectedForm.askAddress && (
                  <div className="space-y-1.5">
                    <label htmlFor="studio-form-address" className="block text-slate-700 font-bold">
                      お届け先 <span className="text-slate-400 font-normal">（任意・当選後でも可）</span>
                    </label>
                    <input
                      id="studio-form-address"
                      type="text"
                      maxLength={SUBMISSION_LIMITS.addressMax}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="郵便番号・ご住所（非公開管理）"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="studio-form-body" className="block text-slate-700 font-bold">
                  {selectedForm.bodyLabel} <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {body.length} / {SUBMISSION_LIMITS.bodyMax}
                </span>
              </div>
              <textarea
                id="studio-form-body"
                rows={4}
                required
                maxLength={SUBMISSION_LIMITS.bodyMax}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={selectedForm.bodyPlaceholder || '内容をご記入ください'}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
              />
            </div>

            {/* Consent Checkbox */}
            <label className="flex items-start gap-2.5 bg-slate-50 border border-slate-200 csm-leaf-sm px-3 py-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreedToPolicy}
                onChange={(e) => setAgreedToPolicy(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-sky-600 shrink-0"
              />
              <span className="text-[11px] text-slate-700 leading-relaxed">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal('privacy');
                  }}
                  className="text-sky-700 font-bold hover:underline cursor-pointer"
                >
                  プライバシーポリシー
                </button>
                ・
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal('terms');
                  }}
                  className="text-sky-700 font-bold hover:underline cursor-pointer"
                >
                  利用規約
                </button>
                に同意して送信します（入力内容は非公開で管理され、他ユーザーには公開されません）。
              </span>
            </label>

            {/* Cloudflare Turnstile bot protection (active when VITE_TURNSTILE_SITE_KEY is configured) */}
            {TURNSTILE_SITE_KEY && user && selectedForm.isOpen && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-700" />
                  <span>送信前の確認（Cloudflare Turnstile）</span>
                </div>
                <TurnstileWidget
                  siteKey={TURNSTILE_SITE_KEY}
                  resetKey={turnstileResetKey}
                  onToken={handleTurnstileToken}
                  onError={handleTurnstileError}
                />
                {turnstileLoadError && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 csm-leaf-sm px-2.5 py-1.5">
                    確認ウィジェットを読み込めませんでした。ページを再読み込みするか、右の「メールアプリで送信」をご利用ください。
                  </p>
                )}
              </div>
            )}

            {errorMsg && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 csm-leaf-sm px-3 py-2">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={
                  submitting ||
                  !user ||
                  !selectedForm.isOpen ||
                  (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)
                }
                className="flex-1 bg-csm-cyan hover:bg-sky-500 disabled:bg-slate-200 disabled:text-slate-500 text-slate-950 font-bold py-3 px-4 csm-leaf-sm text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                <span>
                  {!selectedForm.isOpen
                    ? '現在受付を終了しています'
                    : submitting
                      ? '送信中...'
                      : 'このフォームを送信する'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleMailtoFallback(selectedForm)}
                className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold py-3 px-4 csm-leaf-sm text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>メールアプリで送信</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Signed-in User's Own Submission History */}
      {user && (
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-sky-700 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>{showHistory ? '自分の送信履歴を閉じる' : '自分の送信履歴を見る'}</span>
          </button>

          {showHistory && (
            <div className="mt-3 space-y-2">
              {loadingHistory ? (
                <p className="text-xs text-slate-500">読み込み中...</p>
              ) : myHistory.length === 0 ? (
                <p className="text-xs text-slate-500">送信履歴はまだありません。</p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 csm-leaf-sm bg-slate-50/60">
                  {myHistory.slice(0, 10).map((row) => (
                    <li key={row.id} className="p-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[11px] font-bold border px-1.5 py-0.5 rounded-xs ${SUBMISSION_KIND_LABELS[row.kind].badgeClass}`}
                          >
                            {SUBMISSION_KIND_LABELS[row.kind].shortLabel}
                          </span>
                          <span
                            className={`text-[11px] font-bold border px-1.5 py-0.5 rounded-xs ${SUBMISSION_STATUS_LABELS[row.status].badgeClass}`}
                          >
                            {SUBMISSION_STATUS_LABELS[row.status].label}
                          </span>
                          <span className="text-[11px] font-clock text-slate-500">
                            #{formatReceiptCode(row.id)}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatSubmissionDate(row.createdAtMs)}
                        </span>
                      </div>
                      {row.subject && (
                        <div className="text-xs font-bold text-slate-900">{row.subject}</div>
                      )}
                      <p className="text-xs text-slate-600 line-clamp-2 whitespace-pre-wrap">
                        {row.body}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
