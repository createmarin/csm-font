import { useEffect, useState } from 'react';
import { Check, ExternalLink, FileText, Link2, ShieldCheck, X } from 'lucide-react';
import { LEGAL_DOCUMENTS, type LegalDocId } from '../lib/legalDocuments';

interface LegalModalProps {
  activeDoc: LegalDocId;
  onChangeDoc: (doc: LegalDocId) => void;
  onClose: () => void;
}

export function LegalModal({ activeDoc, onChangeDoc, onClose }: LegalModalProps) {
  const [copied, setCopied] = useState(false);
  const doc = LEGAL_DOCUMENTS[activeDoc];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    setCopied(false);
  }, [activeDoc]);

  const handleCopyLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('legal', activeDoc);
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-csm-cyan/40 csm-leaf w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-csm-cyan-soft/50 border-b border-csm-cyan/30 px-5 py-4 flex flex-col gap-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 bg-white border border-csm-cyan/40 text-sky-700 csm-leaf-sm shrink-0">
                {activeDoc === 'privacy' ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="legal-modal-title"
                  className="font-bold text-base sm:text-lg text-slate-900 leading-snug"
                >
                  {doc.title}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {doc.subtitle} · 制定日：{doc.enactedDate}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={doc.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 border border-slate-200 text-sky-700 text-xs font-bold px-2.5 py-1.5 csm-leaf-sm transition-colors whitespace-nowrap"
                title="公式サイトで開く"
              >
                <span className="hidden sm:inline">公式サイト</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold px-2.5 py-1.5 csm-leaf-sm transition-colors cursor-pointer whitespace-nowrap"
                title="このページのリンクをコピー"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="hidden sm:inline text-emerald-700">コピー済み</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">リンク</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="閉じる"
                className="text-slate-500 hover:text-slate-900 bg-white/80 hover:bg-white border border-slate-200 p-1.5 csm-leaf-sm transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(['privacy', 'terms'] as const).map((id) => {
              const active = activeDoc === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeDoc(id)}
                  className={`px-3.5 py-1.5 text-xs font-bold csm-leaf-sm border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-csm-cyan hover:text-sky-700'
                  }`}
                >
                  {LEGAL_DOCUMENTS[id].shortTitle}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6 space-y-6 text-sm text-slate-700 leading-relaxed">
          <p className="text-slate-800">{doc.intro}</p>

          <div className="space-y-5">
            {doc.sections.map((section) => (
              <section key={section.heading} className="space-y-2.5">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 border-l-4 border-csm-cyan pl-2.5">
                  {section.heading}
                </h3>
                {section.paragraphs?.map((text, idx) => (
                  <p key={idx}>{text}</p>
                ))}
                {section.bullets && (
                  <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                    {section.bullets.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
                {section.note && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 csm-leaf-sm px-3.5 py-2.5">
                    ※ {section.note}
                  </p>
                )}
              </section>
            ))}
          </div>

          <div className="bg-csm-cyan-soft/40 border border-csm-cyan/30 csm-leaf-sm p-4 space-y-2 text-xs sm:text-sm">
            <dl className="space-y-1.5">
              {doc.contactDetails.map((row) => (
                <div key={row.label} className="flex flex-col sm:flex-row sm:gap-3">
                  <dt className="text-slate-500 font-medium sm:w-32 shrink-0">{row.label}</dt>
                  <dd className="text-slate-900 font-bold break-all">
                    {row.href ? (
                      <a href={row.href} className="text-sky-700 hover:underline">
                        {row.value}
                      </a>
                    ) : (
                      row.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {doc.closingNote && (
            <p className="text-xs text-slate-500 leading-relaxed">{doc.closingNote}</p>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-slate-500">
            <span>制定日：{doc.enactedDate}</span>
            <span>以上</span>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="bg-csm-cyan hover:bg-sky-500 text-slate-950 font-bold px-5 py-2 csm-leaf-sm text-xs transition-colors cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
