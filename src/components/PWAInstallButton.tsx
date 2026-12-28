import { useEffect, useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type GuideTab = 'iphone' | 'android';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isIOSSafari, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<GuideTab>('iphone');

  useEffect(() => {
    setTab(isIOS ? 'iphone' : 'android');
  }, [isIOS]);

  // Already running from the home screen in standalone mode.
  if (isInstalled) {
    return null;
  }

  const handleTriggerClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setTab(isIOS ? 'iphone' : 'android');
    setOpen(true);
  };

  return (
    <>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleTriggerClick}
          className={`inline-flex items-center gap-2 px-4 py-2 csm-leaf-sm text-xs font-bold transition-colors cursor-pointer ${
            isInstallable
              ? 'bg-slate-900 hover:bg-slate-800 text-white border border-slate-900'
              : 'bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 hover:border-csm-cyan'
          }`}
        >
          {isInstallable ? (
            <Download className="w-3.5 h-3.5 text-csm-cyan shrink-0" />
          ) : (
            <Smartphone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          )}
          <span>ホーム画面に追加</span>
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 csm-leaf p-6 max-w-sm w-full space-y-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="CSM-Hub アイコン"
                  className="w-11 h-11 rounded-xl border border-slate-200 shrink-0"
                />
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-bold text-base text-slate-900 leading-snug"
                  >
                    ホーム画面に追加
                  </h3>
                  <p className="text-xs text-slate-500">アプリのようにすぐ開けます</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="閉じる"
                className="text-slate-400 hover:text-slate-800 p-1 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 csm-leaf-sm">
              <button
                type="button"
                onClick={() => setTab('iphone')}
                className={`py-1.5 text-xs font-bold csm-leaf-sm transition-colors cursor-pointer ${
                  tab === 'iphone'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                iPhone / iPad
              </button>
              <button
                type="button"
                onClick={() => setTab('android')}
                className={`py-1.5 text-xs font-bold csm-leaf-sm transition-colors cursor-pointer ${
                  tab === 'android'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Android
              </button>
            </div>

            {tab === 'iphone' ? (
              <div className="space-y-3">
                {isIOS && !isIOSSafari && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 csm-leaf-sm leading-relaxed">
                    ホーム画面に追加できない場合は、Safari でこのページを開き直してください。
                  </p>
                )}

                <ol className="space-y-3 text-sm text-slate-700 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white text-xs font-bold shrink-0 mt-0.5">
                      1
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      Safari 下部の
                      <Share className="w-4 h-4 text-sky-600 inline shrink-0" />
                      <strong className="text-slate-900">共有</strong>
                      をタップ
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white text-xs font-bold shrink-0 mt-0.5">
                      2
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      メニューの
                      <PlusSquare className="w-4 h-4 text-slate-700 inline shrink-0" />
                      <strong className="text-slate-900">「ホーム画面に追加」</strong>
                      をタップ
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white text-xs font-bold shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      右上の <strong className="text-slate-900">「追加」</strong> をタップして完了
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                {isInstallable && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      void install();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 csm-leaf-sm text-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-csm-cyan shrink-0" />
                    <span>この端末のホーム画面に追加する</span>
                  </button>
                )}

                <ol className="space-y-3 text-sm text-slate-700 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white text-xs font-bold shrink-0 mt-0.5">
                      1
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      Chrome 右上の
                      <MoreVertical className="w-4 h-4 text-slate-700 inline shrink-0" />
                      <strong className="text-slate-900">メニュー</strong>
                      をタップ
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white text-xs font-bold shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong className="text-slate-900">「ホーム画面に追加」</strong>
                      または
                      <strong className="text-slate-900">「アプリをインストール」</strong>
                      をタップ
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white text-xs font-bold shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      確認画面で <strong className="text-slate-900">「追加」</strong> をタップして完了
                    </span>
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-bold py-2.5 csm-leaf-sm text-xs transition-colors cursor-pointer"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </>
  );
}
