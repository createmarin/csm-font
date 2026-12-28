import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, ExternalLink, Info, Link2, Newspaper, QrCode, ShoppingBag, X } from 'lucide-react';
import { BilogSection } from './components/BilogSection';
import { CsmIdGateSection } from './components/CsmIdGateSection';
import { CsmLiSection } from './components/CsmLiSection';
import { DepartureBoard } from './components/DepartureBoard';
import { InfoSection } from './components/InfoSection';
import { LaunchCountdownBanner } from './components/LaunchCountdownBanner';
import { LegalModal } from './components/LegalModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StoreSection } from './components/StoreSection';
import {
  playBilogApproachBroadcast,
  playChime,
  setSoundEnabled,
  stopApproachBroadcast,
} from './lib/audio';
import {
  buildBilogApproachText,
  fetchBilogSchedule,
  fetchTimeTreeUpcoming,
  isInApproachWindow,
  resolveActiveBilogSchedule,
  type BilogSchedule,
  type TimeTreeUpcomingEvent,
} from './lib/bilogSchedule';
import { CSM_LI_CODE_PATTERN } from './lib/csmLiLinks';
import type { LegalDocId } from './lib/legalDocuments';
import { LINE_LABELS, SHOW_CSM_LI_TAB, type HubTab } from './lib/portalData';
import { STUDIO_FORM_ID_PATTERN } from './lib/studioForms';

interface ModalState {
  title: string;
  message: string;
  linkUrl?: string;
  linkLabel?: string;
}

const TRACK_TABS: {
  id: HubTab;
  track: string;
  title: string;
  sub: string;
  accentText: string;
  activeBorder: string;
  activeBg: string;
  logo?: string;
  logoHeight?: string;
  colSpanClass?: string;
  icon: typeof Newspaper;
}[] = [
  {
    id: 'bilog',
    track: LINE_LABELS.bilog.track,
    title: LINE_LABELS.bilog.name,
    sub: LINE_LABELS.bilog.sub,
    accentText: 'text-neutral-950',
    activeBorder: 'border-neutral-950',
    activeBg: 'bg-neutral-100',
    logo: '/assets/aistudio/bilog____3f7b0061.png',
    logoHeight: 'h-5',
    icon: Newspaper,
  },
  {
    id: 'store',
    track: LINE_LABELS.store.track,
    title: LINE_LABELS.store.name,
    sub: LINE_LABELS.store.sub,
    accentText: 'text-emerald-700',
    activeBorder: 'border-emerald-500',
    activeBg: 'bg-emerald-50/70',
    logo: '/assets/aistudio/csmstores_29837ec1.png',
    logoHeight: 'h-6',
    icon: ShoppingBag,
  },
  {
    id: 'id',
    track: LINE_LABELS.id.track,
    title: LINE_LABELS.id.name,
    sub: LINE_LABELS.id.sub,
    accentText: 'text-sky-700',
    activeBorder: 'border-csm-cyan',
    activeBg: 'bg-csm-cyan-soft/80',
    logo: '/assets/aistudio/CSM-ID_______3c9593d1.png',
    logoHeight: 'h-5',
    icon: QrCode,
  },
  {
    id: 'info',
    track: LINE_LABELS.info.track,
    title: LINE_LABELS.info.name,
    sub: LINE_LABELS.info.sub,
    accentText: 'text-sky-700',
    activeBorder: 'border-csm-cyan',
    activeBg: 'bg-csm-cyan-soft/70',
    icon: Info,
  },
  {
    id: 'csmli',
    track: LINE_LABELS.csmli.track,
    title: LINE_LABELS.csmli.name,
    sub: LINE_LABELS.csmli.sub,
    accentText: 'text-violet-700',
    activeBorder: 'border-violet-500',
    activeBg: 'bg-violet-50/80',
    colSpanClass: 'col-span-2 lg:col-span-1',
    icon: Link2,
  },
];

const VISIBLE_TRACK_TABS = SHOW_CSM_LI_TAB
  ? TRACK_TABS
  : TRACK_TABS.filter((tab) => tab.id !== 'csmli');

function readInitialKoresukiId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('koresuki') ?? '').trim();
    return /^[0-9]{1,32}$/.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function readInitialLegalDoc(): LegalDocId | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('legal') ?? '').trim().toLowerCase();
    if (raw === 'privacy' || raw === 'terms') return raw;
    return null;
  } catch {
    return null;
  }
}

function readInitialCsmLiCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('li') ?? '').trim();
    return CSM_LI_CODE_PATTERN.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function readInitialFormId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('form') ?? '').trim();
    return STUDIO_FORM_ID_PATTERN.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [pendingKoresukiId, setPendingKoresukiId] = useState<string | null>(() =>
    readInitialKoresukiId()
  );
  const [pendingLiCode, setPendingLiCode] = useState<string | null>(() =>
    readInitialCsmLiCode()
  );
  const [pendingFormId, setPendingFormId] = useState<string | null>(() =>
    readInitialFormId()
  );
  const [activeTab, setActiveTab] = useState<HubTab>(() => {
    if (readInitialKoresukiId()) return 'bilog';
    if (readInitialCsmLiCode()) return 'csmli';
    if (readInitialFormId()) return 'info';
    return 'id';
  });
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(() => readInitialLegalDoc());
  const [soundOn, setSoundOn] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [manualSchedule, setManualSchedule] = useState<BilogSchedule | null>(null);
  const [timeTreeUpcoming, setTimeTreeUpcoming] = useState<TimeTreeUpcomingEvent[]>([]);
  const [calendarOverview, setCalendarOverview] = useState('');
  const [loadingTimeTree, setLoadingTimeTree] = useState(true);
  const [broadcastText, setBroadcastText] = useState<string | null>(null);

  const clearPendingLiCode = useCallback(() => {
    setPendingLiCode(null);
  }, []);

  const clearPendingFormId = useCallback(() => {
    setPendingFormId(null);
  }, []);

  const openLegalDoc = useCallback((doc: LegalDocId) => {
    setLegalDoc(doc);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('legal', doc);
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  const closeLegalDoc = useCallback(() => {
    setLegalDoc(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('legal')) {
        url.searchParams.delete('legal');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  useEffect(() => {
    if (!pendingKoresukiId) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('koresuki')) {
        url.searchParams.delete('koresuki');
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, [pendingKoresukiId]);

  const clearPendingKoresuki = useCallback(() => {
    setPendingKoresukiId(null);
  }, []);

  const loadTimeTree = useCallback(async (refresh = false) => {
    setLoadingTimeTree(true);
    try {
      const [feed, manual] = await Promise.all([
        fetchTimeTreeUpcoming(refresh),
        refresh ? fetchBilogSchedule() : Promise.resolve(undefined),
      ]);
      setTimeTreeUpcoming(feed.upcoming);
      if (feed.calendarOverview) {
        setCalendarOverview(feed.calendarOverview);
      }
      if (manual !== undefined) {
        setManualSchedule(manual);
      }
    } finally {
      setLoadingTimeTree(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchBilogSchedule().then((data) => {
      if (active) setManualSchedule(data);
    });
    void loadTimeTree(false);
    return () => {
      active = false;
    };
  }, [loadTimeTree]);

  const activeBilogSchedule = useMemo(
    () => resolveActiveBilogSchedule(manualSchedule, timeTreeUpcoming),
    [manualSchedule, timeTreeUpcoming]
  );

  const handleStopBroadcast = useCallback(() => {
    stopApproachBroadcast();
    setBroadcastText(null);
  }, []);

  const handlePlayBilogApproach = useCallback(() => {
    const text = buildBilogApproachText(activeBilogSchedule);
    setBroadcastText(text);
    void playBilogApproachBroadcast(text, () => {
      setBroadcastText(null);
    });
  }, [activeBilogSchedule]);

  // Automatically trigger Bilog approach broadcast once during the 5-minute window before publishTime (default 17:55-18:00 JST).
  useEffect(() => {
    if (!activeBilogSchedule || !activeBilogSchedule.enabled) return;

    const storageKey = `csm_bilog_announced:${activeBilogSchedule.publishDate}:${activeBilogSchedule.publishTime}:${activeBilogSchedule.title}`;

    const checkWindow = () => {
      if (!isInApproachWindow(activeBilogSchedule, Date.now(), 5)) return;
      try {
        if (window.localStorage.getItem(storageKey) === '1') return;
        window.localStorage.setItem(storageKey, '1');
      } catch {
        // Proceed even if localStorage is blocked.
      }
      handlePlayBilogApproach();
    };

    checkWindow();
    const timer = window.setInterval(checkWindow, 15000);
    return () => window.clearInterval(timer);
  }, [activeBilogSchedule, handlePlayBilogApproach]);

  const handleToggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (!next) {
        setBroadcastText(null);
      }
      return next;
    });
  };

  const switchTab = (tab: HubTab) => {
    playChime();
    setActiveTab(tab);
  };

  const openNotify = (
    title: string,
    message: string,
    linkUrl?: string,
    linkLabel?: string
  ) => {
    setModal({ title, message, linkUrl, linkLabel });
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans flex flex-col relative overflow-x-clip">
      {/* Subtle signature geometric backdrop shapes (謎の図形) */}
      <img
        src="/assets/aistudio/___________f93de22f.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none fixed -top-24 -right-28 w-[420px] md:w-[540px] h-auto opacity-[0.06] z-0"
      />
      <img
        src="/assets/aistudio/___________f93de22f.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none fixed -bottom-28 -left-32 w-[380px] md:w-[480px] h-auto opacity-[0.05] z-0"
      />

      <main className="relative z-10 flex-grow max-w-7xl w-full mx-auto px-4 pt-3 pb-6 md:px-6 md:pt-4 md:pb-7 space-y-6">
        {/* Large Centered CSM-Hub Logo */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => switchTab('id')}
            className="inline-flex items-center justify-center cursor-pointer hover:opacity-85 transition-opacity -my-4 sm:-my-5 md:-my-6"
            aria-label="CSM-Hub トップへ"
          >
            {!logoFailed ? (
              <img
                src="/assets/aistudio/CSM-Hub____bc7a083d.png"
                alt="CSM-Hub"
                referrerPolicy="no-referrer"
                className="h-24 sm:h-28 md:h-32 w-auto max-w-full object-contain block"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <span className="font-sans font-extrabold text-4xl sm:text-5xl text-slate-900 tracking-wide whitespace-nowrap py-5 sm:py-6 md:py-7">
                CSM-Hub
              </span>
            )}
          </button>
        </div>

        {/* Home Screen Install Button (auto-hidden when already installed or unsupported) */}
        <PWAInstallButton />

        {/* Launch Countdown Banner (auto-switches at 2026-12-27 17:00 JST) */}
        <LaunchCountdownBanner />

        {/* Large LED Departure Board */}
        <DepartureBoard
          soundEnabled={soundOn}
          onToggleSound={handleToggleSound}
          onSelectTrack={switchTab}
          onFilterSound={() => playChime()}
          schedule={activeBilogSchedule}
          broadcastText={broadcastText}
          isBroadcasting={Boolean(broadcastText)}
          onTriggerBilogApproach={handlePlayBilogApproach}
          onStopBroadcast={handleStopBroadcast}
        />

        {/* Platform Switch Tabs with Official Logos & Leaf Motif */}
        <nav
          aria-label="のりかえ案内"
          className={`grid grid-cols-2 ${
            SHOW_CSM_LI_TAB ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-3 md:gap-4`}
        >
          {VISIBLE_TRACK_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`relative overflow-hidden border-2 csm-leaf p-4 text-left transition-colors cursor-pointer ${
                  tab.colSpanClass ?? ''
                } ${
                  active
                    ? `${tab.activeBorder} ${tab.activeBg}`
                    : 'bg-white border-slate-200 hover:border-csm-cyan/70 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5 gap-2">
                  <span className={`text-xs font-bold font-sans ${tab.accentText}`}>
                    {tab.track}
                  </span>
                  {tab.logo ? (
                    <img
                      src={tab.logo}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className={`${tab.logoHeight ?? 'h-5'} w-auto object-contain max-w-[110px]`}
                    />
                  ) : (
                    <Icon className={`w-5 h-5 ${tab.accentText}`} />
                  )}
                </div>
                <div className="text-sm md:text-base font-bold text-slate-900 whitespace-nowrap truncate">
                  {tab.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">{tab.sub}</div>
              </button>
            );
          })}
        </nav>

        {/* Active Platform Content */}
        {activeTab === 'bilog' && (
          <BilogSection
            activeSchedule={activeBilogSchedule}
            manualSchedule={manualSchedule}
            calendarOverview={calendarOverview}
            loadingTimeTree={loadingTimeTree}
            onRefreshTimeTree={() => void loadTimeTree(true)}
            onManualScheduleChange={setManualSchedule}
            isBroadcasting={Boolean(broadcastText)}
            broadcastText={broadcastText}
            onPlayApproach={handlePlayBilogApproach}
            onStopBroadcast={handleStopBroadcast}
            onNotify={openNotify}
            pendingKoresukiId={pendingKoresukiId}
            onClearPendingKoresuki={clearPendingKoresuki}
          />
        )}
        {activeTab === 'store' && <StoreSection />}
        {activeTab === 'id' && <CsmIdGateSection onNotify={openNotify} />}
        {activeTab === 'info' && (
          <InfoSection
            initialFormId={pendingFormId}
            onClearInitialFormId={clearPendingFormId}
            onActionSound={() => playChime()}
            onNotify={openNotify}
            onOpenLegal={openLegalDoc}
          />
        )}
        {activeTab === 'csmli' && (
          <CsmLiSection
            initialCode={pendingLiCode}
            onClearInitialCode={clearPendingLiCode}
            onActionSound={() => playChime()}
          />
        )}
      </main>

      <div className="relative z-10 mt-10">
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 pb-3 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => openLegalDoc('terms')}
            className="hover:text-sky-700 hover:underline transition-colors cursor-pointer"
          >
            利用規約
          </button>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <button
            type="button"
            onClick={() => openLegalDoc('privacy')}
            className="hover:text-sky-700 hover:underline transition-colors cursor-pointer"
          >
            プライバシーポリシー
          </button>
        </div>
        <csmarin-footer></csmarin-footer>
      </div>

      {/* Legal Documents Modal */}
      {legalDoc && (
        <LegalModal
          activeDoc={legalDoc}
          onChangeDoc={openLegalDoc}
          onClose={closeLegalDoc}
        />
      )}

      {/* Notification / Article Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 csm-leaf p-6 max-w-md w-full space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-csm-cyan shrink-0" />
                <h3 className="font-bold text-base text-slate-900 leading-snug">
                  {modal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="閉じる"
                className="text-slate-400 hover:text-slate-800 p-1 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{modal.message}</p>
            <div className="flex items-center gap-2 pt-1">
              {modal.linkUrl && (
                <a
                  href={modal.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 bg-csm-cyan hover:bg-sky-500 text-slate-950 font-bold py-2.5 px-4 csm-leaf-sm text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>{modal.linkLabel ?? 'リンクを開く'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setModal(null)}
                className={`${modal.linkUrl ? 'px-5' : 'w-full'} bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-bold py-2.5 csm-leaf-sm text-xs transition-colors cursor-pointer`}
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
