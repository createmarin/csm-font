import { Train, Wifi } from 'lucide-react';
import type { AvatarColor, CardTheme, FavoriteLine } from '../lib/csmProfileSchema';
import { LINE_LABELS } from '../lib/portalData';
import { CsmIdAvatar } from './CsmIdAvatar';

interface CsmPassportCardProps {
  displayName: string;
  handle?: string;
  csmIdCode: string;
  roleTitle?: string;
  homeStation?: string;
  avatarColor: AvatarColor;
  cardTheme: CardTheme;
  favoriteLine: FavoriteLine;
  photoURL?: string;
  isGateCheckedIn: boolean;
  interactive?: boolean;
  busy?: boolean;
  onTouch?: () => void;
}

const THEME_CLASSES: Record<CardTheme, { bg: string; border: string; accent: string }> = {
  shinkansen: {
    bg: 'bg-gradient-to-br from-slate-900 via-slate-800 to-shinkansen-blue',
    border: 'border-led-cyan/60',
    accent: 'text-led-cyan',
  },
  midnight: {
    bg: 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800',
    border: 'border-slate-500/70',
    accent: 'text-slate-200',
  },
  amber: {
    bg: 'bg-gradient-to-br from-slate-900 via-stone-900 to-amber-900/80',
    border: 'border-led-orange/60',
    accent: 'text-led-orange',
  },
  emerald: {
    bg: 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950',
    border: 'border-led-green/60',
    accent: 'text-led-green',
  },
};

export function CsmPassportCard({
  displayName,
  handle,
  csmIdCode,
  roleTitle,
  homeStation,
  avatarColor,
  cardTheme,
  favoriteLine,
  photoURL,
  isGateCheckedIn,
  interactive = false,
  busy = false,
  onTouch,
}: CsmPassportCardProps) {
  const theme = THEME_CLASSES[cardTheme];
  const lineInfo = LINE_LABELS[favoriteLine];

  return (
    <button
      type="button"
      onClick={onTouch}
      disabled={!interactive || busy}
      className={`text-left w-full max-w-md min-h-[228px] csm-leaf-lg p-6 ${theme.bg} border-2 ${theme.border} relative overflow-hidden transition-transform duration-200 ${
        isGateCheckedIn ? 'ic-card-glow' : 'shadow-xl'
      } ${interactive && !busy ? 'cursor-pointer hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-csm-cyan' : 'cursor-default'}`}
    >
      <img
        src="/assets/aistudio/___________f93de22f.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute -right-12 -bottom-12 w-56 h-auto opacity-20 pointer-events-none select-none"
      />
      <div className="absolute right-4 bottom-10 opacity-[0.08] text-white pointer-events-none">
        <Train className="w-24 h-24" />
      </div>

      <div className="flex items-start justify-between relative z-10 gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center bg-white px-2 h-6 csm-leaf-sm shrink-0 overflow-hidden">
            <img
              src="/assets/aistudio/CSM-ID_______3c9593d1.png"
              alt="CSM-ID"
              referrerPolicy="no-referrer"
              className="h-6 w-auto object-contain block"
            />
          </span>
          <span className={`text-[11px] font-bold tracking-widest font-chakra ${theme.accent}`}>
            PASSPORT
          </span>
        </div>
        <div className="w-9 h-6 bg-amber-400/85 rounded-sm border border-amber-200/60 flex items-center justify-center shrink-0">
          <div className="w-4 h-3 border border-amber-900/50 rounded-[2px]" />
        </div>
      </div>

      <div className="my-5 flex items-center gap-3.5 relative z-10 min-w-0">
        <CsmIdAvatar name={displayName} photoURL={photoURL} color={avatarColor} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xl font-black text-white tracking-wide truncate max-w-[220px]">
              {displayName || 'GUEST PASS'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5 flex-wrap">
            {handle ? (
              <span className="font-mono text-slate-200 truncate">@{handle}</span>
            ) : (
              <span className="font-mono text-slate-400">未登録ゲスト</span>
            )}
            {roleTitle ? (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="truncate">{roleTitle}</span>
              </>
            ) : null}
          </div>
          <div className="text-[11px] font-mono text-slate-300/90 mt-1.5 tabular-nums tracking-wider">
            {csmIdCode}
          </div>
        </div>
      </div>

      <div className="flex items-end justify-between relative z-10 gap-3 pt-2 border-t border-white/10">
        <div className="text-[11px] text-slate-300/90 leading-snug min-w-0">
          <div className="truncate">
            拠点: <span className="text-white font-medium">{homeStation || '未設定'}</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
            <span>{lineInfo.track} {lineInfo.name}</span>
          </div>
          <div className="text-[10px] text-slate-400 truncate mt-0.5">
            状態: {isGateCheckedIn ? '入場済（通過）' : '未入場'}
          </div>
        </div>
        <div className={`flex items-center gap-1 font-chakra font-bold text-[11px] shrink-0 ${theme.accent}`}>
          <span className="whitespace-nowrap">
            {interactive ? (isGateCheckedIn ? 'タッチして出場' : 'タッチして入場') : 'IC PASS'}
          </span>
          <Wifi className="w-4 h-4 rotate-90" />
        </div>
      </div>
    </button>
  );
}
