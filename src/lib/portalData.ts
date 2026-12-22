import type { FavoriteLine } from './csmProfileSchema';

export type BoardCategory = 'WEB' | '物販' | 'アカウント' | 'サービス';

export interface LineMeta {
  track: string;
  name: string;
  sub: string;
  summary: string;
  category: BoardCategory;
  ledColorClass: string;
}

export const LINE_LABELS: Record<FavoriteLine, LineMeta> = {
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
    summary: 'お問い合わせ · スタジオ概要 · お知らせ',
    category: 'サービス',
    ledColorClass: 'text-sky-300',
  },
};

export interface ScheduleItem {
  track: string;
  type: BoardCategory;
  dest: string;
  title: string;
  colorClass: string;
  tab: FavoriteLine;
}

export const SCHEDULE_DATA: ScheduleItem[] = (['bilog', 'store', 'id', 'info'] as const).map(
  (tab) => {
    const meta = LINE_LABELS[tab];
    return {
      track: meta.track,
      type: meta.category,
      dest: meta.name,
      title: meta.summary,
      colorClass: meta.ledColorClass,
      tab,
    };
  }
);
