import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, ExternalLink, Info } from 'lucide-react';
import { useCsmAuth } from '../contexts/CsmAuthContext';
import { isBilogAdminUser } from '../lib/bilogSchedule';
import { LINE_LABELS } from '../lib/portalData';
import type { LegalDocId } from '../lib/legalDocuments';
import {
  BUILT_IN_STUDIO_FORMS,
  fetchStudioForms,
  sortStudioForms,
  type StudioFormDefinition,
} from '../lib/studioForms';
import { FormManagerPanel } from './FormManagerPanel';
import { StudioFormPanel } from './StudioFormPanel';
import { SubmissionsInbox } from './SubmissionsInbox';
import { WpArticleFeed } from './WpArticleFeed';

const STUDIO_EMAIL = 'info@csmarin.com';
const CORPORATE_URL = 'https://www.csmarin.com';

interface InfoSectionProps {
  initialFormId?: string | null;
  onClearInitialFormId?: () => void;
  onActionSound: () => void;
  onNotify: (title: string, message: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
}

export function InfoSection({
  initialFormId = null,
  onClearInitialFormId,
  onActionSound,
  onNotify,
  onOpenLegal,
}: InfoSectionProps) {
  const { authReady, user } = useCsmAuth();
  const isAdmin = isBilogAdminUser(user);
  const [inboxRefreshToken, setInboxRefreshToken] = useState(0);
  const [customForms, setCustomForms] = useState<StudioFormDefinition[]>([]);
  const [loadingForms, setLoadingForms] = useState(true);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(initialFormId);

  const loadForms = useCallback(async () => {
    setLoadingForms(true);
    try {
      const rows = await fetchStudioForms(isAdmin);
      setCustomForms(rows);
    } catch {
      // Keep built-in forms available even if custom catalog fails to load
      setCustomForms([]);
    } finally {
      setLoadingForms(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    void loadForms();
  }, [authReady, loadForms]);

  useEffect(() => {
    if (!initialFormId) return;
    setSelectedFormId(initialFormId);
    onClearInitialFormId?.();
  }, [initialFormId, onClearInitialFormId]);

  const handleSelectForm = useCallback((formId: string | null) => {
    setSelectedFormId(formId);
    try {
      const url = new URL(window.location.href);
      if (formId) {
        url.searchParams.set('form', formId);
      } else {
        url.searchParams.delete('form');
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  const allForms = useMemo(
    () => sortStudioForms([...customForms, ...BUILT_IN_STUDIO_FORMS]),
    [customForms]
  );

  const line = LINE_LABELS.info;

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
        <StudioFormPanel
          forms={allForms}
          loadingForms={loadingForms}
          selectedFormId={selectedFormId}
          onSelectForm={handleSelectForm}
          onActionSound={onActionSound}
          onNotify={onNotify}
          onOpenLegal={onOpenLegal}
          onSubmitted={() => {
            if (isAdmin) setInboxRefreshToken((prev) => prev + 1);
          }}
        />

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

      {isAdmin && user && (
        <div className="space-y-6">
          <FormManagerPanel
            adminUid={user.uid}
            customForms={customForms}
            onFormsChanged={() => void loadForms()}
            onSelectFormForPreview={(formId) => {
              onActionSound();
              handleSelectForm(formId);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNotify={onNotify}
          />
          <SubmissionsInbox
            forms={allForms}
            refreshToken={inboxRefreshToken}
            onNotify={onNotify}
          />
        </div>
      )}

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
