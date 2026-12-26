import type { FavoriteLine } from './csmProfileSchema';

export type HubTab = FavoriteLine | 'csmli';
export type BoardCategory = 'WEB' | '物販' | 'アカウント' | 'サービス';

export interface LineMeta {
  track: string;
  name: string;
  sub: string;
  summary: string;
  category: BoardCategory;
  ledColorClass: string;
}

export const LINE_LABELS: Record<HubTab, LineMeta> = {
  bilog: {
    track: '1番線',
    name: 'Bilog線',
    sub: 'Web Media & Calendar',
    summary: '毎週水曜18時更新 · 公式カレンダー · Bilog公式サイト',
    category: 'WEB',
    ledColorClass: 'text-white',
  },
  store: {
    track: '2番線',
    name: 'CSMストア線',
    sub: 'Official Online Store',
    summary: '公式オンラインストア',
    category: '物販',
    ledColorClass: 'text-led-green',
  },
  id: {
    track: '3番線',
    name: 'CSM-ID 改札口',
    sub: 'Google ID & Profile',
    summary: 'Googleアカウント連携 · マイプロフィール',
    category: 'アカウント',
    ledColorClass: 'text-led-cyan',
  },
  info: {
    track: '4番線',
    name: 'うすブルーの窓口',
    sub: 'Contact & Studio Info',
    summary: 'お問い合わせ · 各種フォーム（CSM-Forms） · スタジオ概要 · お知らせ',
    category: 'サービス',
    ledColorClass: 'text-sky-300',
  },
  csmli: {
    track: '5番線',
    name: 'csm.li',
    sub: '5-Digit Short URL (仮)',
    summary: '数字5桁の短縮コード入力 · 仮運用中',
    category: 'サービス',
    ledColorClass: 'text-violet-300',
  },
};

export interface ScheduleItem {
  track: string;
  type: BoardCategory;
  dest: string;
  title: string;
  colorClass: string;
  tab: HubTab;
}

/**
 * Set to true once csm.li is acquired and officially announced.
 * While false, Track 5 stays hidden from the departure board and tab bar
 * (direct preview remains accessible via ?li=00001).
 */
export const SHOW_CSM_LI_TAB = false;

const VISIBLE_TABS: readonly HubTab[] = SHOW_CSM_LI_TAB
  ? ['bilog', 'store', 'id', 'info', 'csmli']
  : ['bilog', 'store', 'id', 'info'];

export const SCHEDULE_DATA: ScheduleItem[] = VISIBLE_TABS.map((tab) => {
  const meta = LINE_LABELS[tab];
  return {
    track: meta.track,
    type: meta.category,
    dest: meta.name,
    title: meta.summary,
    colorClass: meta.ledColorClass,
    tab,
  };
});
