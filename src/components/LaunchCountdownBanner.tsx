import { useEffect, useState } from 'react';
import { CalendarClock, Sparkles, X } from 'lucide-react';

// 2026-12-27 17:00:00 JST
const LAUNCH_AT_MS = Date.parse('2026-12-27T17:00:00+09:00');
// Auto-hide the post-launch celebration state 24 hours after opening
const CELEBRATION_END_MS = LAUNCH_AT_MS + 24 * 60 * 60 * 1000;
const DISMISS_KEY = 'csm_launch_banner_dismissed_v1';

interface TimeParts {
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
}

function getTimeParts(remainingMs: number): TimeParts {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    days,
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

export function LaunchCountdownBanner() {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (nowMs >= CELEBRATION_END_MS) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [nowMs]);

  if (nowMs >= CELEBRATION_END_MS) {
    return null;
  }

  const remainingMs = LAUNCH_AT_MS - nowMs;
  const isLaunched = remainingMs <= 0;

  if (isLaunched && dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors.
    }
  };

  if (isLaunched) {
    return (
      <section
        aria-label="サービス開始のお知らせ"
        className="relative overflow-hidden bg-neutral-950 text-white border border-csm-cyan/60 csm-leaf px-4 py-3.5 sm:px-6 sm:py-4 shadow-sm"
      >
        <img
          src="/assets/aistudio/___________f93de22f.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute -right-10 -bottom-12 w-44 h-auto opacity-[0.14]"
        />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-csm-cyan text-slate-950 csm-leaf-sm shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-csm-cyan tracking-wider font-chakra">
                2026.12.27 <span className="font-clock">17:00</span> OPEN
              </div>
              <p className="text-sm sm:text-base font-bold text-white leading-snug">
                CSM-Hub・CSM-ID 正式サービスを開始しました
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="お知らせを閉じる"
            className="text-slate-400 hover:text-white p-1.5 csm-leaf-sm transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </section>
    );
  }

  const parts = getTimeParts(remainingMs);

  return (
    <section
      aria-label="サービス開始カウントダウン"
      className="relative overflow-hidden bg-neutral-950 text-white border border-csm-cyan/50 csm-leaf px-4 py-3.5 sm:px-6 sm:py-4 shadow-sm"
    >
      <img
        src="/assets/aistudio/___________f93de22f.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none absolute -right-10 -bottom-12 w-48 h-auto opacity-[0.13]"
      />
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-csm-cyan/15 border border-csm-cyan/50 text-csm-cyan csm-leaf-sm shrink-0">
            <CalendarClock className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-csm-cyan tracking-wider flex items-center gap-2 flex-wrap">
              <span className="font-chakra">GRAND OPEN</span>
              <span className="text-slate-300 font-normal">
                2026年12月27日 <span className="font-clock tabular-nums">17:00</span>（日本時間）
              </span>
            </div>
            <p className="text-sm sm:text-base font-bold text-white leading-snug mt-0.5">
              CSM-Hub・CSM-ID サービス開始まで
            </p>
          </div>
        </div>

        <div
          className="flex items-baseline gap-2 sm:gap-2.5 self-start md:self-auto pl-11 md:pl-0 shrink-0 tabular-nums"
          aria-live="off"
        >
          {parts.days > 0 && (
            <div className="flex items-baseline gap-0.5">
              <span className="font-clock text-2xl sm:text-3xl font-bold text-csm-cyan leading-none">
                {parts.days}
              </span>
              <span className="text-xs font-bold text-slate-300">日</span>
            </div>
          )}
          <div className="flex items-baseline gap-1 bg-white/5 border border-white/15 csm-leaf-sm px-3 py-1.5">
            <span className="font-clock text-2xl sm:text-3xl font-bold text-white leading-none tracking-wider">
              {parts.hours}:{parts.minutes}:{parts.seconds}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
