import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Delete,
  ExternalLink,
  Link2,
  RotateCcw,
} from 'lucide-react';
import {
  buildPlannedCsmLiUrl,
  buildProvisionalCsmLiUrl,
  CSM_LI_CODE_PATTERN,
  CSM_LI_LINKS,
  findCsmLiEntry,
} from '../lib/csmLiLinks';

interface CsmLiSectionProps {
  initialCode?: string | null;
  onClearInitialCode?: () => void;
  onActionSound: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function CsmLiSection({
  initialCode,
  onClearInitialCode,
  onActionSound,
}: CsmLiSectionProps) {
  const [code, setCode] = useState<string>(() =>
    initialCode && CSM_LI_CODE_PATTERN.test(initialCode) ? initialCode : ''
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!initialCode) return;
    if (CSM_LI_CODE_PATTERN.test(initialCode)) {
      setCode(initialCode);
    }
    onClearInitialCode?.();
  }, [initialCode, onClearInitialCode]);

  const isComplete = code.length === 5;
  const matchedEntry = isComplete ? findCsmLiEntry(code) : undefined;

  const appendDigit = (digit: string) => {
    setCode((prev) => {
      if (prev.length >= 5) return prev;
      onActionSound();
      return `${prev}${digit}`;
    });
  };

  const handleBackspace = () => {
    setCode((prev) => {
      if (!prev) return prev;
      onActionSound();
      return prev.slice(0, -1);
    });
  };

  const handleClear = () => {
    if (!code) return;
    onActionSound();
    setCode('');
  };

  const handleInputChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '').slice(0, 5);
    setCode(digitsOnly);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onActionSound();
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!matchedEntry) return;
    onActionSound();
    window.open(matchedEntry.url, '_blank', 'noopener,noreferrer');
  };

  return (
    <section className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden bg-slate-950 text-white p-5 csm-leaf border border-violet-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <img
          src="/assets/aistudio/___________f93de22f.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="hidden sm:block absolute -right-10 -bottom-12 w-44 h-auto opacity-[0.12] pointer-events-none select-none"
        />
        <div className="flex items-center gap-4 relative z-10">
          <div className="p-2.5 bg-violet-500/20 border border-violet-400/50 text-violet-200 csm-leaf-sm shrink-0">
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
              <span>5番線：csm.li</span>
              <span className="text-[11px] font-bold bg-violet-500/25 border border-violet-300/40 text-violet-100 px-2 py-0.5 csm-leaf-sm">
                仮運用中
              </span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              5桁の番号を入力して対象のサイトへダイレクトに移動（ドメイン取得後に csm.li へ切り替え予定）
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 5-digit Ticket Code Entry & Keypad */}
        <div className="lg:col-span-6 bg-white border border-violet-200 csm-leaf p-6 space-y-5 shadow-xs">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="csm-li-code-input"
                className="text-sm font-bold text-slate-900"
              >
                短縮コード（数字5桁）
              </label>
              <span className="text-xs text-slate-500 font-chakra">
                {code.length} / 5
              </span>
            </div>

            {/* 5-digit Display Boxes backed by an accessible input */}
            <div className="relative">
              <div className="grid grid-cols-5 gap-2 sm:gap-3" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((index) => {
                  const char = code[index] ?? '';
                  const isActive = index === code.length && code.length < 5;
                  return (
                    <div
                      key={index}
                      className={`h-16 sm:h-20 flex items-center justify-center border-2 csm-leaf-sm font-clock text-3xl sm:text-4xl font-bold transition-colors select-none ${
                        char
                          ? 'bg-slate-950 border-violet-500 text-violet-200'
                          : isActive
                            ? 'bg-violet-50 border-violet-400 text-slate-300'
                            : 'bg-slate-50 border-slate-200 text-slate-300'
                      }`}
                    >
                      {char || '•'}
                    </div>
                  );
                })}
              </div>
              <input
                id="csm-li-code-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={5}
                value={code}
                onChange={(e) => handleInputChange(e.target.value)}
                aria-label="5桁の短縮コードを入力"
                className="absolute inset-0 w-full h-full opacity-0 cursor-text"
              />
            </div>

            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2 flex-wrap">
              <span className="font-mono break-all">
                仮URL: https://hub.csmarin.com/?li={code.padEnd(5, '0')}
              </span>
              <span className="font-mono text-violet-700 break-all">
                予定: https://csm.li/{code.padEnd(5, '0')}/
              </span>
            </div>

            {/* Touch-friendly Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {KEYPAD_KEYS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendDigit(digit)}
                  className="h-12 bg-slate-50 hover:bg-violet-50 active:bg-violet-100 border border-slate-200 hover:border-violet-300 text-slate-900 font-clock text-xl font-bold csm-leaf-sm transition-colors cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                className="h-12 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold csm-leaf-sm transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>クリア</span>
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-12 bg-slate-50 hover:bg-violet-50 active:bg-violet-100 border border-slate-200 hover:border-violet-300 text-slate-900 font-clock text-xl font-bold csm-leaf-sm transition-colors cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="1文字消す"
                className="h-12 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold csm-leaf-sm transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                <Delete className="w-4 h-4" />
                <span>消す</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Destination Preview + Registered Provisional Codes */}
        <div className="lg:col-span-6 space-y-5">
          {/* Result Card */}
          {!isComplete ? (
            <div className="bg-slate-50 border border-dashed border-slate-300 csm-leaf p-6 space-y-2 text-center">
              <div className="text-sm font-bold text-slate-700">
                数字を5桁入力すると行き先が表示されます
              </div>
              <p className="text-xs text-slate-500">
                キーボード入力・テンキー・貼り付けに対応しています。下の一覧から選ぶこともできます。
              </p>
            </div>
          ) : matchedEntry ? (
            <div className="bg-white border-2 border-violet-500 csm-leaf p-6 space-y-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-violet-700 flex items-center gap-2">
                    <span className="font-clock text-base">{matchedEntry.code}</span>
                    <span>· {matchedEntry.category}</span>
                  </div>
                  <h4 className="text-lg font-bold text-slate-900 mt-1">
                    {matchedEntry.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1">{matchedEntry.description}</p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 csm-leaf-sm px-3 py-2 text-xs text-slate-700 font-mono break-all">
                {matchedEntry.url}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={matchedEntry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onActionSound()}
                  className="flex-1 bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 px-4 csm-leaf-sm text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <span>このサイトへ翔ぶ</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      buildProvisionalCsmLiUrl(matchedEntry.code),
                      matchedEntry.code
                    )
                  }
                  className="bg-white hover:bg-violet-50 border border-violet-200 text-violet-700 font-bold py-3 px-4 csm-leaf-sm text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === matchedEntry.code ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">コピー済み</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>仮リンクをコピー</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50/70 border border-amber-300 csm-leaf p-6 space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  コード <span className="font-clock text-base">{code}</span> は未登録です
                </span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                現在は仮運用中のため、登録済みの5桁コードのみ移動できます。
                csm.li ドメイン取得後は{' '}
                <span className="font-mono">{buildPlannedCsmLiUrl(code)}</span>{' '}
                へ対応予定です。
              </p>
            </div>
          )}

          {/* Registered Provisional Codes List */}
          <div className="bg-white border border-slate-200 csm-leaf p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <h4 className="font-bold text-sm text-slate-900">
                登録済みの仮コード（{CSM_LI_LINKS.length}件）
              </h4>
              <span className="text-[11px] text-slate-500">タップして入力</span>
            </div>
            <div className="divide-y divide-slate-100">
              {CSM_LI_LINKS.map((entry) => {
                const selected = code === entry.code;
                return (
                  <button
                    key={entry.code}
                    type="button"
                    onClick={() => {
                      onActionSound();
                      setCode(entry.code);
                    }}
                    className={`w-full py-2.5 px-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer rounded-md ${
                      selected ? 'bg-violet-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-clock text-sm font-bold px-2 py-1 csm-leaf-sm shrink-0 ${
                          selected
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-900 text-violet-200'
                        }`}
                      >
                        {entry.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {entry.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {entry.category}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
