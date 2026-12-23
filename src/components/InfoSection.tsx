import { useState, type FormEvent } from 'react';
import { Building2, ExternalLink, Info, Mail, Send } from 'lucide-react';
import { LINE_LABELS } from '../lib/portalData';
import type { LegalDocId } from '../lib/legalDocuments';
import { WpArticleFeed } from './WpArticleFeed';

const STUDIO_EMAIL = 'info@csmarin.com';
const CORPORATE_URL = 'https://www.csmarin.com';

interface InfoSectionProps {
  onActionSound: () => void;
  onNotify: (title: string, message: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
}

export function InfoSection({ onActionSound, onNotify, onOpenLegal }: InfoSectionProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const line = LINE_LABELS.info;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onActionSound();
    const subject = encodeURIComponent(`【CSM-Hubお問い合わせ】${name.trim() || 'ご連絡'}`);
    const body = encodeURIComponent(
      `お名前: ${name.trim()}\n返信先メール: ${email.trim()}\n\n${message.trim()}`
    );
    window.location.href = `mailto:${STUDIO_EMAIL}?subject=${subject}&body=${body}`;
    onNotify(
      'メールアプリを開きます',
      `宛先 ${STUDIO_EMAIL} への入力内容を準備しました。起動しない場合は、画面右のメールアドレスから直接お送りください。`
    );
  };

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
        <div className="bg-white border border-csm-cyan/30 csm-leaf p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h4 className="font-bold text-sm flex items-center gap-2 text-slate-900">
              <Mail className="w-4 h-4 text-sky-700" />
              お問い合わせ
            </h4>
            <a
              href={`mailto:${STUDIO_EMAIL}`}
              className="text-xs font-medium text-sky-700 hover:underline break-all"
            >
              {STUDIO_EMAIL}
            </a>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="info-name" className="block text-slate-700 font-medium">
                お名前
              </label>
              <input
                id="info-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="お名前"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="info-email" className="block text-slate-700 font-medium">
                メールアドレス
              </label>
              <input
                id="info-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="info@example.com"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="info-message" className="block text-slate-700 font-medium">
                内容
              </label>
              <textarea
                id="info-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="お問い合わせ内容をご記入ください"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-csm-cyan focus:bg-white"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-csm-cyan hover:bg-sky-500 text-slate-950 font-bold py-3 px-4 csm-leaf-sm text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>メールを作成して送る</span>
            </button>
          </form>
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
