export interface CsmLiEntry {
  code: string; // Exactly 5 digits
  title: string;
  description: string;
  url: string;
  category: string;
}

/**
 * Provisional short-link directory used while csm.li domain registration is pending.
 * Switching to the live csm.li domain later only requires updating buildCsmLiUrl() / resolver.
 */
export const CSM_LI_PROVISIONAL_BASE = 'https://hub.csmarin.com/';
export const CSM_LI_PLANNED_ORIGIN = 'https://csm.li/';
export const CSM_LI_CODE_PATTERN = /^[0-9]{5}$/;

export const CSM_LI_LINKS: readonly CsmLiEntry[] = [
  {
    code: '00001',
    title: 'CSM-Hub トップ',
    description: 'クリエイティブスタジオ眞凛 総合ポータル',
    url: 'https://hub.csmarin.com/',
    category: 'ポータル',
  },
  {
    code: '00002',
    title: 'Bilog（Webメディア）',
    description: '毎週水曜18時更新の公式ブログ・Webメディア',
    url: 'https://bilog.csmarin.com/',
    category: 'WEB',
  },
  {
    code: '00003',
    title: 'CSMストア（storesネット店）',
    description: '公式オンラインストア（物理グッズ・関連商品）',
    url: 'https://csmarin.stores.jp/',
    category: '物販',
  },
  {
    code: '00004',
    title: 'クリエイティブスタジオ眞凛 公式サイト',
    description: 'コーポレートサイト・お知らせ・制作実績',
    url: 'https://www.csmarin.com/',
    category: '公式',
  },
  {
    code: '00005',
    title: 'プライバシーポリシー',
    description: 'クリエイティブスタジオ眞凛 グループ共通ポリシー',
    url: 'https://www.csmarin.com/privacy-policy/',
    category: '規約',
  },
  {
    code: '00006',
    title: '利用規約',
    description: 'クリエイティブスタジオ眞凛 グループ共通利用規約',
    url: 'https://www.csmarin.com/terms/',
    category: '規約',
  },
];

export function findCsmLiEntry(code: string): CsmLiEntry | undefined {
  const normalized = code.trim();
  if (!CSM_LI_CODE_PATTERN.test(normalized)) return undefined;
  return CSM_LI_LINKS.find((entry) => entry.code === normalized);
}

export function buildProvisionalCsmLiUrl(code: string): string {
  return `${CSM_LI_PROVISIONAL_BASE}?li=${encodeURIComponent(code)}`;
}

export function buildPlannedCsmLiUrl(code: string): string {
  return `${CSM_LI_PLANNED_ORIGIN}${encodeURIComponent(code)}/`;
}
