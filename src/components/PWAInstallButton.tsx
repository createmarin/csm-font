import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isIOSSafari, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Already running from the home screen in standalone mode.
  if (isInstalled) {
    return null;
  }

  // Android / Chromium / Edge native install prompt.
  if (isInstallable) {
    return (
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white border border-slate-900 px-4 py-2 csm-leaf-sm text-xs font-bold transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-csm-cyan shrink-0" />
          <span>ホーム画面に追加</span>
        </button>
      </div>
    );
  }

  // iPhone / iPad flow (WebKit does not emit beforeinstallprompt).
  if (isIOS) {
    return (
      <>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 hover:border-csm-cyan px-4 py-2 csm-leaf-sm text-xs font-bold transition-colors cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>ホーム画面に追加</span>
          </button>
        </div>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-ios-guide-title"
          >
            <div className="bg-white border border-slate-200 csm-leaf p-6 max-w-sm w-full space-y-4 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png"
                    alt="CSM-Hub アイコン"
                    className="w-11 h-11 rounded-xl border border-slate-200 shrink-0"
                  />
                  <div>
                    <h3
                      id="pwa-ios-guide-title"
                      className="font-bold text-base text-slate-900 leading-snug"
                    >
                      ホーム画面に追加
                    </h3>
                    <p className="text-xs text-slate-500">iPhone / iPad（Safari）</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="閉じる"
                  className="text-slate-400 hover:text-slate-800 p-1 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!isIOSSafari && (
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
                    画面下の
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

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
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

  return null;
}
