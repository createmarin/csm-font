import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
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
  onActionSound: () => void;
  onNotify: (title: string, message: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
  onSubmitted?: (submission: StudioSubmission) => void;
}

const KIND_ORDER: readonly SubmissionKind[] = ['message', 'inquiry', 'present'];

function renderKindIcon(kind: SubmissionKind) {
  if (kind === 'message') return <Heart className="w-4 h-4" />;
  if (kind === 'present') return <Gift className="w-4 h-4" />;
  return <Mail className="w-4 h-4" />;
}

export function StudioFormPanel({
  onActionSound,
  onNotify,
  onOpenLegal,
  onSubmitted,
}: StudioFormPanelProps) {
  const { authReady, user, profile, privateInfo, busy: authBusy, signInWithCsmId } = useCsmAuth();

  const [kind, setKind] = useState<SubmissionKind>('message');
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

  const handleKindChange = (nextKind: SubmissionKind) => {
    onActionSound();
    setKind(nextKind);
    setErrorMsg(null);
    setLastSubmitted(null);
  };

  const handleMailtoFallback = () => {
    onActionSound();
    const kindMeta = SUBMISSION_KIND_LABELS[kind];
    const mailSubject = encodeURIComponent(
      `【CSM-Hub ${kindMeta.label}】${subject.trim() || name.trim() || 'ご連絡'}`
    );
    const lines = [
      `種別: ${kindMeta.label}`,
      `お名前: ${name.trim()}`,
      email.trim() ? `返信先メール: ${email.trim()}` : '',
      subject.trim() ? `件名・企画名: ${subject.trim()}` : '',
      kind === 'present' && keyword.trim() ? `合言葉: ${keyword.trim()}` : '',
      kind === 'present' && address.trim() ? `お届け先: ${address.trim()}` : '',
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

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      setErrorMsg(
        '直接送信にはCSM-IDログインが必要です。ログインせずに送る場合は下の「メールアプリで送信」をご利用ください。'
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

    const input = {
      kind,
      name,
      email,
      subject,
      body,
      keyword,
      address,
      agreedToPolicy,
    };

    const validationError = validateSubmissionInput(input);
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
      const created = await createStudioSubmission(user.uid, profile?.csmIdCode, input);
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
        `${SUBMISSION_KIND_LABELS[kind].label}を受け付けました`,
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

  const activeMeta = SUBMISSION_KIND_LABELS[kind];

  return (
    <div className="bg-white border border-csm-cyan/30 csm-leaf p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-sky-700" />
          <h4 className="font-bold text-sm text-slate-900">
            送信フォーム（窓口）
          </h4>
        </div>
        <a
          href={`mailto:${STUDIO_EMAIL}`}
          className="text-xs font-medium text-sky-700 hover:underline break-all"
        >
          {STUDIO_EMAIL}
        </a>
      </div>

      {/* Category Switch Tabs */}
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="フォーム種別">
        {KIND_ORDER.map((itemKind) => {
          const active = kind === itemKind;
          return (
            <button
              key={itemKind}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleKindChange(itemKind)}
              className={`px-2 py-2.5 text-xs font-bold border-2 csm-leaf-sm transition-colors flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
                active
                  ? itemKind === 'present'
                    ? 'bg-amber-50 border-amber-500 text-amber-900'
                    : itemKind === 'message'
                      ? 'bg-csm-cyan-soft/80 border-csm-cyan text-slate-950'
                      : 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-csm-cyan/70 hover:text-slate-900'
              }`}
            >
              {renderKindIcon(itemKind)}
              <span className="whitespace-nowrap">{SUBMISSION_KIND_LABELS[itemKind].shortLabel}</span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 csm-leaf-sm px-3 py-2">
        {activeMeta.description}
      </p>

      {/* Receipt Confirmation Banner */}
      {lastSubmitted && (
        <div className="bg-emerald-50 border border-emerald-300 csm-leaf-sm p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{SUBMISSION_KIND_LABELS[lastSubmitted.kind].label}を受け付けました</span>
          </div>
          <p className="text-xs text-emerald-900/80">
            受付番号：
            <span className="font-mono font-bold bg-white border border-emerald-200 px-1.5 py-0.5 rounded-xs">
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

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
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
              {kind === 'message' ? 'ニックネーム / お名前' : 'お名前'}{' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              id="studio-form-name"
              type="text"
              required
              maxLength={SUBMISSION_LIMITS.nameMax}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === 'message' ? '例：やまぐち旅人' : 'お名前'}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="studio-form-email" className="block text-slate-700 font-bold">
              メールアドレス{' '}
              {kind === 'message' ? (
                <span className="text-slate-400 font-normal">（任意）</span>
              ) : (
                <span className="text-rose-600">*</span>
              )}
            </label>
            <input
              id="studio-form-email"
              type="email"
              required={kind !== 'message'}
              maxLength={SUBMISSION_LIMITS.emailMax}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="info@example.com"
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
            />
          </div>
        </div>

        {(kind === 'inquiry' || kind === 'present') && (
          <div className="space-y-1.5">
            <label htmlFor="studio-form-subject" className="block text-slate-700 font-bold">
              {kind === 'present' ? '応募する企画・キャンペーン名' : '件名'}{' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              id="studio-form-subject"
              type="text"
              required
              maxLength={SUBMISSION_LIMITS.subjectMax}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={
                kind === 'present'
                  ? '例：開通記念プレゼント企画'
                  : '例：コラボ・制作のご相談'
              }
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
            />
          </div>
        )}

        {kind === 'present' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="studio-form-keyword" className="block text-slate-700 font-bold">
                合言葉・キーワード <span className="text-slate-400 font-normal">（任意）</span>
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
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="studio-form-body" className="block text-slate-700 font-bold">
              {kind === 'message'
                ? 'メッセージ本文'
                : kind === 'present'
                  ? '応募コメント・ひとこと'
                  : 'お問い合わせ内容'}{' '}
              <span className="text-rose-600">*</span>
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
            placeholder={
              kind === 'message'
                ? '記事の感想やリクエスト、応援メッセージなどをご自由にどうぞ'
                : kind === 'present'
                  ? '応募のひとことや希望賞品などをご記入ください'
                  : 'お問い合わせ内容をご記入ください'
            }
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
        {TURNSTILE_SITE_KEY && user && (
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
            disabled={submitting || !user || (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)}
            className="flex-1 bg-csm-cyan hover:bg-sky-500 disabled:bg-slate-200 disabled:text-slate-500 text-slate-950 font-bold py-3 px-4 csm-leaf-sm text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? '送信中...' : 'CSM-Hub から送信する'}</span>
          </button>
          <button
            type="button"
            onClick={handleMailtoFallback}
            className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold py-3 px-4 csm-leaf-sm text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>メールアプリで送信</span>
          </button>
        </div>
      </form>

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
                          <span className="text-[11px] font-mono text-slate-500">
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
