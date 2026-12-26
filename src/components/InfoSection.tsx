import {
  Building2,
  ExternalLink,
  Gift,
  Heart,
  Info,
  Mail,
  MessageSquareText,
} from 'lucide-react';
import { LINE_LABELS } from '../lib/portalData';
import type { LegalDocId } from '../lib/legalDocuments';
import { WpArticleFeed } from './WpArticleFeed';

const STUDIO_EMAIL = 'info@csmarin.com';
const CORPORATE_URL = 'https://www.csmarin.com';
const FORMS_URL = 'https://form.csmarin.com/';

interface InfoSectionProps {
  initialFormId?: string | null;
  onClearInitialFormId?: () => void;
  onActionSound: () => void;
  onNotify: (title: string, message: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
}

export function InfoSection({
  initialFormId = null,
  onActionSound,
  onOpenLegal,
}: InfoSectionProps) {
  const line = LINE_LABELS.info;

  // Keep a direct target URL when someone visits hub.csmarin.com/?form=...
  const redirectedFormUrl = initialFormId
    ? `${FORMS_URL}?form=${encodeURIComponent(initialFormId)}`
    : null;

  const formShortcuts = [
    {
      id: 'default-message',
      title: '応援メッセージ',
      description: '感想・リクエスト・応援コメント',
      href: `${FORMS_URL}?form=default-message`,
      icon: Heart,
      cardClass: 'bg-csm-cyan-soft/40 border-csm-cyan/40 hover:border-csm-cyan hover:bg-csm-cyan-soft/70',
      iconClass: 'text-sky-700',
    },
    {
      id: 'default-inquiry',
      title: 'お問い合わせ',
      description: '制作のご相談・不具合報告・各種連絡',
      href: `${FORMS_URL}?form=default-inquiry`,
      icon: Mail,
      cardClass: 'bg-slate-50 border-slate-200 hover:border-slate-800 hover:bg-slate-100/70',
      iconClass: 'text-slate-700',
    },
    {
      id: 'campaigns',
      title: '各企画・プレゼント応募',
      description: '実施中の企画フォーム一覧を見る',
      href: FORMS_URL,
      icon: Gift,
      cardClass: 'bg-amber-50/55 border-amber-300/80 hover:border-amber-500 hover:bg-amber-50',
      iconClass: 'text-amber-700',
    },
  ];

  return (
    <section className="space-y-6">
      <div className="relative overflow-hidden bg-csm-cyan-soft/60 p-5 csm-leaf border border-csm-cyan/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <img
          src="/assets/aistudio/___________f93de22f.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="hidden sm:block absolute -right-10 -bottom-12 w-44 h-auto opacity-[0.12] pointer-events-none select-none"
        />
        <div className="flex items-center gap-4 relative z-10">
          <div className="p-2.5 bg-white border border-csm-cyan/40 text-sky-700 csm-leaf-sm shrink-0">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {line.track}：{line.name}
            </h3>
            <p className="text-xs text-slate-700 mt-0.5">{line.summary}</p>
          </div>
        </div>

        <a
          href={CORPORATE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="relative z-10 inline-flex items-center justify-center gap-2 bg-csm-cyan hover:bg-sky-500 text-slate-950 font-bold px-4 py-2.5 csm-leaf-sm text-xs transition-colors whitespace-nowrap shrink-0"
        >
          <span>コーポレートサイトへ</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Official Forms Hub Card (form.csmarin.com) */}
        <div className="bg-white border border-csm-cyan/30 csm-leaf p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-sky-700" />
              <h4 className="font-bold text-sm text-slate-900">
                公式フォーム（CSM-Forms）
              </h4>
            </div>
            <span className="text-xs font-mono text-slate-500">form.csmarin.com</span>
          </div>

          {redirectedFormUrl && (
            <div className="bg-sky-50 border border-sky-300 csm-leaf-sm p-3.5 space-y-2">
              <p className="text-xs font-bold text-sky-900">
                各種フォームは専用サイト「CSM-Forms」へ移転しました。
              </p>
              <a
                href={redirectedFormUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onActionSound}
                className="inline-flex items-center gap-1.5 bg-sky-700 hover:bg-sky-800 text-white font-bold px-3.5 py-2 csm-leaf-sm text-xs transition-colors"
              >
                <span>指定のフォームを開く</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          <p className="text-sm text-slate-700 leading-relaxed">
            応援メッセージ・お問い合わせ・各企画のプレゼント応募など、企画ごとの専用フォームは公式フォームサイト <strong>CSM-Forms</strong> で受け付けています。CSM-ID でのログインに対応しています。
          </p>

          <div className="space-y-2.5">
            {formShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onActionSound}
                  className={`flex items-center justify-between gap-3 border-2 csm-leaf-sm p-4 transition-colors group ${item.cardClass}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-white border border-slate-200/80 csm-leaf-sm shrink-0">
                      <Icon className={`w-4 h-4 ${item.iconClass}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-600 mt-0.5">{item.description}</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-900 shrink-0 transition-colors" />
                </a>
              );
            })}
          </div>

          <a
            href={FORMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onActionSound}
            className="w-full bg-csm-cyan hover:bg-sky-500 text-slate-950 font-bold py-3.5 px-4 csm-leaf-sm text-sm transition-colors flex items-center justify-center gap-2"
          >
            <span>CSM-Forms を開く</span>
            <ExternalLink className="w-4 h-4" />
          </a>

          <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>フォームが使えない場合の直接メール</span>
            <a
              href={`mailto:${STUDIO_EMAIL}`}
              className="font-medium text-sky-700 hover:underline break-all"
            >
              {STUDIO_EMAIL}
            </a>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-csm-cyan/30 csm-leaf p-6 space-y-4 shadow-xs">
            <h4 className="font-bold text-sm flex items-center gap-2 border-b border-slate-200 pb-3 text-slate-900">
              <Building2 className="w-4 h-4 text-sky-700" />
              スタジオ概要
            </h4>

            <div className="py-2 px-3 bg-csm-cyan-soft/50 border border-csm-cyan/20 csm-leaf-sm">
              <img
                src="/assets/aistudio/CS_________3ce58399.png"
                alt="CREATIVESTUDIO眞凛"
                referrerPolicy="no-referrer"
                className="h-7 md:h-8 w-auto object-contain max-w-full"
              />
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">スタジオ名</dt>
                <dd className="font-bold text-slate-900 text-right">クリエイティブスタジオ眞凛</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">英文スタジオ名</dt>
                <dd className="font-bold text-slate-900 text-right font-chakra tracking-wide">
                  CREATIVE STUDIO MARIN
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">代表</dt>
                <dd className="text-slate-800 text-right">眞凛(代表スタジオ長)</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">メンバー(従業員)数</dt>
                <dd className="text-slate-800 text-right">1名(総創作チーム)</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">メール</dt>
                <dd className="text-right">
                  <a
                    href={`mailto:${STUDIO_EMAIL}`}
                    className="font-medium text-sky-700 hover:underline break-all"
                  >
                    {STUDIO_EMAIL}
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">公式フォーム</dt>
                <dd className="text-right">
                  <a
                    href={FORMS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                  >
                    <span>CSM-Forms を開く</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">コーポレートサイト</dt>
                <dd className="text-right">
                  <a
                    href={CORPORATE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                  >
                    <span>公式サイトを開く</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">Webメディア (Bilog)</dt>
                <dd className="text-right">
                  <a
                    href="https://bilog.csmarin.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-neutral-950 hover:underline"
                  >
                    <span>公式サイトを開く</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">公式ストア</dt>
                <dd className="text-right">
                  <a
                    href="https://csmarin.stores.jp"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    <span>公式ストアを開く</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 shrink-0">規約・ポリシー</dt>
                <dd className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      onActionSound();
                      onOpenLegal('terms');
                    }}
                    className="font-medium text-sky-700 hover:underline cursor-pointer"
                  >
                    利用規約
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onActionSound();
                      onOpenLegal('privacy');
                    }}
                    className="font-medium text-sky-700 hover:underline cursor-pointer"
                  >
                    プライバシーポリシー
                  </button>
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-csm-cyan/30 csm-leaf p-6 flex items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="text-sm font-bold text-slate-900">公式 X (旧Twitter)</div>
              <p className="text-xs text-slate-600 mt-1">
                最新の開発状況やリリース情報を配信しています
              </p>
            </div>
            <a
              href="https://x.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold px-4 py-2.5 csm-leaf-sm text-xs transition-colors whitespace-nowrap shrink-0"
            >
              <span>開く</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex justify-end">
          <a
            href={`${CORPORATE_URL}/info/`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
          >
            <span>お知らせ一覧を開く</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <WpArticleFeed
          title="インフォメーション（最新のお知らせ）"
          endpointBase={CORPORATE_URL}
          accent="sky"
          perPage={6}
          searchable={false}
          showThumbnails={false}
        />
      </div>
    </section>
  );
}
