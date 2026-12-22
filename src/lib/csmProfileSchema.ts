import type { Timestamp } from 'firebase/firestore';

export type AvatarColor = 'cyan' | 'orange' | 'green' | 'yellow' | 'blue';
export type CardTheme = 'shinkansen' | 'midnight' | 'amber' | 'emerald';
export type FavoriteLine = 'bilog' | 'store' | 'id' | 'info';

export const CSM_PROFILE_LIMITS = {
  uidMax: 128,
  csmIdCodeLen: 13,
  displayNameMin: 1,
  displayNameMax: 40,
  handleMin: 3,
  handleMax: 24,
  bioMax: 280,
  roleTitleMax: 40,
  homeStationMax: 30,
  photoURLMax: 48000,
  photoURLHttpsMax: 500,
  linksMax: 200,
  emailMax: 254,
} as const;

export const CSM_PROFILE_PATTERNS = {
  id: /^[a-zA-Z0-9_\-]+$/,
  csmIdCode: /^CSM-[0-9]{4}-[A-Z0-9]{4}$/,
  handle: /^[a-zA-Z0-9_\-]+$/,
  httpsOrEmpty: /^(|https:\/\/[^\s]+)$/,
  photoURL: /^(|https:\/\/[^\s]+|data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+)$/,
} as const;

export const AVATAR_COLORS: readonly AvatarColor[] = ['cyan', 'orange', 'green', 'yellow', 'blue'];
export const CARD_THEMES: readonly CardTheme[] = ['shinkansen', 'midnight', 'amber', 'emerald'];
export const FAVORITE_LINES: readonly FavoriteLine[] = ['bilog', 'store', 'id', 'info'];

export interface CsmProfile {
  uid: string;
  csmIdCode: string;
  displayName: string;
  handle: string;
  bio: string;
  roleTitle: string;
  homeStation: string;
  avatarColor: AvatarColor;
  cardTheme: CardTheme;
  favoriteLine: FavoriteLine;
  photoURL: string;
  links: string;
  isGateCheckedIn: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CsmProfilePrivate {
  uid: string;
  email: string;
  emailVerified: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CsmProfileFormInput {
  displayName: string;
  handle: string;
  bio: string;
  roleTitle: string;
  homeStation: string;
  avatarColor: AvatarColor;
  cardTheme: CardTheme;
  favoriteLine: FavoriteLine;
  photoURL: string;
  links: string;
}

export function generateCsmIdCode(uid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  const numPart = String((unsigned % 9000) + 1000);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let alphaPart = '';
  let seed = (unsigned ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < 4; i += 1) {
    alphaPart += alphabet[seed % alphabet.length];
    seed = Math.floor(seed / alphabet.length) || ((i + 1) * 7919);
  }
  return `CSM-${numPart}-${alphaPart}`;
}

export function suggestHandle(rawEmail: string | null, uid: string): string {
  const emailPrefix = (rawEmail ?? '').split('@')[0] ?? '';
  const cleaned = emailPrefix.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, CSM_PROFILE_LIMITS.handleMax);
  if (cleaned.length >= CSM_PROFILE_LIMITS.handleMin) {
    return cleaned.toLowerCase();
  }
  const uidClean = uid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 8).toLowerCase();
  return `csm_${uidClean}`.slice(0, CSM_PROFILE_LIMITS.handleMax);
}

export function sanitizeHttpsUrl(raw: string, maxLen: number): string {
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return '';
  if (CSM_PROFILE_PATTERNS.httpsOrEmpty.test(trimmed)) return trimmed;
  return '';
}

export function sanitizePhotoUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > CSM_PROFILE_LIMITS.photoURLMax) return '';
  if (CSM_PROFILE_PATTERNS.photoURL.test(trimmed)) return trimmed;
  return '';
}

export function validateProfileForm(
  input: CsmProfileFormInput
): Partial<Record<keyof CsmProfileFormInput, string>> {
  const errors: Partial<Record<keyof CsmProfileFormInput, string>> = {};
  const displayName = input.displayName.trim();
  const handle = input.handle.trim();
  const bio = input.bio.trim();
  const roleTitle = input.roleTitle.trim();
  const homeStation = input.homeStation.trim();
  const links = input.links.trim();
  const photoURL = input.photoURL.trim();

  if (displayName.length < CSM_PROFILE_LIMITS.displayNameMin) {
    errors.displayName = '表示名を入力してください。';
  } else if (displayName.length > CSM_PROFILE_LIMITS.displayNameMax) {
    errors.displayName = `表示名は${CSM_PROFILE_LIMITS.displayNameMax}文字以内で入力してください。`;
  }

  if (handle.length < CSM_PROFILE_LIMITS.handleMin) {
    errors.handle = `CSMハンドルは${CSM_PROFILE_LIMITS.handleMin}文字以上で入力してください。`;
  } else if (handle.length > CSM_PROFILE_LIMITS.handleMax) {
    errors.handle = `CSMハンドルは${CSM_PROFILE_LIMITS.handleMax}文字以内で入力してください。`;
  } else if (!CSM_PROFILE_PATTERNS.handle.test(handle)) {
    errors.handle = '半角英数字・ハイフン・アンダースコアのみ使用できます。';
  }

  if (bio.length > CSM_PROFILE_LIMITS.bioMax) {
    errors.bio = `自己紹介は${CSM_PROFILE_LIMITS.bioMax}文字以内で入力してください。`;
  }

  if (roleTitle.length > CSM_PROFILE_LIMITS.roleTitleMax) {
    errors.roleTitle = `肩書き・役割は${CSM_PROFILE_LIMITS.roleTitleMax}文字以内で入力してください。`;
  }

  if (homeStation.length > CSM_PROFILE_LIMITS.homeStationMax) {
    errors.homeStation = `最寄り駅・拠点は${CSM_PROFILE_LIMITS.homeStationMax}文字以内で入力してください。`;
  }

  if (links && (links.length > CSM_PROFILE_LIMITS.linksMax || !CSM_PROFILE_PATTERNS.httpsOrEmpty.test(links))) {
    errors.links = 'https:// で始まる有効なURLを入力してください（200文字以内）。';
  }

  if (
    photoURL &&
    (photoURL.length > CSM_PROFILE_LIMITS.photoURLMax ||
      !CSM_PROFILE_PATTERNS.photoURL.test(photoURL))
  ) {
    errors.photoURL = '画像をアップロードするか、https:// で始まる画像URLを入力してください。';
  }

  return errors;
}

export function normalizeProfilePayload(input: CsmProfileFormInput): CsmProfileFormInput {
  return {
    displayName: input.displayName.trim().slice(0, CSM_PROFILE_LIMITS.displayNameMax),
    handle: input.handle.trim().slice(0, CSM_PROFILE_LIMITS.handleMax),
    bio: input.bio.trim().slice(0, CSM_PROFILE_LIMITS.bioMax),
    roleTitle: input.roleTitle.trim().slice(0, CSM_PROFILE_LIMITS.roleTitleMax),
    homeStation: input.homeStation.trim().slice(0, CSM_PROFILE_LIMITS.homeStationMax),
    avatarColor: AVATAR_COLORS.includes(input.avatarColor) ? input.avatarColor : 'cyan',
    cardTheme: CARD_THEMES.includes(input.cardTheme) ? input.cardTheme : 'shinkansen',
    favoriteLine: FAVORITE_LINES.includes(input.favoriteLine) ? input.favoriteLine : 'id',
    photoURL: sanitizePhotoUrl(input.photoURL),
    links: sanitizeHttpsUrl(input.links, CSM_PROFILE_LIMITS.linksMax),
  };
}
