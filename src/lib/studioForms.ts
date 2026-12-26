import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { SubmissionKind } from './studioSubmissions';

export const STUDIO_FORMS_COLLECTION = 'studioForms';

export const DEFAULT_MESSAGE_FORM_ID = 'default-message';
export const DEFAULT_INQUIRY_FORM_ID = 'default-inquiry';

// Mirrors firebase-blueprint.json StudioForm constraints verbatim.
export const STUDIO_FORM_LIMITS = {
  formIdMax: 64,
  titleMin: 1,
  titleMax: 80,
  descriptionMax: 400,
  deadlineTextMax: 60,
  bodyLabelMin: 1,
  bodyLabelMax: 60,
  bodyPlaceholderMax: 120,
  keywordLabelMax: 60,
  sortOrderMin: 0,
  sortOrderMax: 999,
  createdByMax: 128,
} as const;

export const STUDIO_FORM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export interface StudioFormDefinition {
  id: string;
  isBuiltIn: boolean;
  title: string;
  kind: SubmissionKind;
  description: string;
  deadlineText: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  askSubject: boolean;
  askKeyword: boolean;
  keywordLabel: string;
  askAddress: boolean;
  requireEmail: boolean;
  isOpen: boolean;
  sortOrder: number;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudioFormInput {
  title: string;
  kind: SubmissionKind;
  description: string;
  deadlineText: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  askKeyword: boolean;
  keywordLabel: string;
  askAddress: boolean;
  requireEmail: boolean;
  isOpen: boolean;
  sortOrder: number;
}

export const BUILT_IN_STUDIO_FORMS: readonly StudioFormDefinition[] = [
  {
    id: DEFAULT_MESSAGE_FORM_ID,
    isBuiltIn: true,
    title: '応援メッセージ',
    kind: 'message',
    description: '記事の感想やリクエスト、応援コメントをお気軽にお送りください（メールアドレス任意）。',
    deadlineText: '常設受付',
    bodyLabel: 'メッセージ本文',
    bodyPlaceholder: '記事の感想やリクエスト、応援メッセージなどをご自由にどうぞ',
    askSubject: false,
    askKeyword: false,
    keywordLabel: '',
    askAddress: false,
    requireEmail: false,
    isOpen: true,
    sortOrder: 900,
    createdBy: 'system',
    createdAtMs: 0,
    updatedAtMs: 0,
  },
  {
    id: DEFAULT_INQUIRY_FORM_ID,
    isBuiltIn: true,
    title: 'お問い合わせ',
    kind: 'inquiry',
    description: 'コラボ・制作のご相談、不具合報告、各種ご連絡はこちらからお送りください。',
    deadlineText: '常設受付',
    bodyLabel: 'お問い合わせ内容',
    bodyPlaceholder: 'お問い合わせ内容をご記入ください',
    askSubject: true,
    askKeyword: false,
    keywordLabel: '',
    askAddress: false,
    requireEmail: true,
    isOpen: true,
    sortOrder: 910,
    createdBy: 'system',
    createdAtMs: 0,
    updatedAtMs: 0,
  },
];

function clampText(raw: string | undefined | null, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

function clampSortOrder(val: number): number {
  if (!Number.isFinite(val)) return 100;
  return Math.min(STUDIO_FORM_LIMITS.sortOrderMax, Math.max(STUDIO_FORM_LIMITS.sortOrderMin, Math.round(val)));
}

function tsToMs(val: unknown): number {
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

function generateFormId(): string {
  const rand = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(rand);
  } else {
    for (let i = 0; i < rand.length; i += 1) {
      rand[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `form_${Date.now().toString(36)}_${hex}`;
}

export function isBuiltInFormId(formId: string): boolean {
  return formId === DEFAULT_MESSAGE_FORM_ID || formId === DEFAULT_INQUIRY_FORM_ID;
}

export function buildFormShareUrl(formId: string): string {
  if (typeof window === 'undefined') {
    return `https://hub.csmarin.com/?form=${encodeURIComponent(formId)}`;
  }
  try {
    const url = new URL('/', window.location.origin);
    url.searchParams.set('form', formId);
    return url.toString();
  } catch {
    return `https://hub.csmarin.com/?form=${encodeURIComponent(formId)}`;
  }
}

export function validateStudioFormInput(input: StudioFormInput): string | null {
  const title = input.title.trim();
  const description = input.description.trim();
  const deadlineText = input.deadlineText.trim();
  const bodyLabel = input.bodyLabel.trim();
  const bodyPlaceholder = input.bodyPlaceholder.trim();
  const keywordLabel = input.keywordLabel.trim();

  if (title.length < STUDIO_FORM_LIMITS.titleMin || title.length > STUDIO_FORM_LIMITS.titleMax) {
    return `フォーム名（企画名）は1〜${STUDIO_FORM_LIMITS.titleMax}文字で入力してください。`;
  }
  if (description.length > STUDIO_FORM_LIMITS.descriptionMax) {
    return `説明文は${STUDIO_FORM_LIMITS.descriptionMax}文字以内で入力してください。`;
  }
  if (deadlineText.length > STUDIO_FORM_LIMITS.deadlineTextMax) {
    return `締切・受付期間は${STUDIO_FORM_LIMITS.deadlineTextMax}文字以内で入力してください。`;
  }
  if (bodyLabel.length < STUDIO_FORM_LIMITS.bodyLabelMin || bodyLabel.length > STUDIO_FORM_LIMITS.bodyLabelMax) {
    return `質問文（本文ラベル）は1〜${STUDIO_FORM_LIMITS.bodyLabelMax}文字で入力してください。`;
  }
  if (bodyPlaceholder.length > STUDIO_FORM_LIMITS.bodyPlaceholderMax) {
    return `入力ヒントは${STUDIO_FORM_LIMITS.bodyPlaceholderMax}文字以内で入力してください。`;
  }
  if (keywordLabel.length > STUDIO_FORM_LIMITS.keywordLabelMax) {
    return `合言葉のラベルは${STUDIO_FORM_LIMITS.keywordLabelMax}文字以内で入力してください。`;
  }
  if (
    !Number.isFinite(input.sortOrder) ||
    input.sortOrder < STUDIO_FORM_LIMITS.sortOrderMin ||
    input.sortOrder > STUDIO_FORM_LIMITS.sortOrderMax
  ) {
    return `表示順は${STUDIO_FORM_LIMITS.sortOrderMin}〜${STUDIO_FORM_LIMITS.sortOrderMax}の数値で入力してください。`;
  }
  return null;
}

function docToStudioForm(id: string, data: Record<string, unknown>): StudioFormDefinition {
  const kindRaw = data.kind;
  const kind: SubmissionKind =
    kindRaw === 'message' || kindRaw === 'inquiry' || kindRaw === 'present'
      ? kindRaw
      : 'present';

  return {
    id,
    isBuiltIn: false,
    title: String(data.title ?? ''),
    kind,
    description: String(data.description ?? ''),
    deadlineText: String(data.deadlineText ?? ''),
    bodyLabel: String(data.bodyLabel ?? 'メッセージ・応募内容'),
    bodyPlaceholder: String(data.bodyPlaceholder ?? ''),
    askSubject: false,
    askKeyword: Boolean(data.askKeyword),
    keywordLabel: String(data.keywordLabel ?? ''),
    askAddress: Boolean(data.askAddress),
    requireEmail: Boolean(data.requireEmail),
    isOpen: Boolean(data.isOpen),
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
    createdBy: String(data.createdBy ?? ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export function sortStudioForms(forms: StudioFormDefinition[]): StudioFormDefinition[] {
  return [...forms].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return b.createdAtMs - a.createdAtMs;
  });
}

export async function fetchStudioForms(includeClosed: boolean): Promise<StudioFormDefinition[]> {
  try {
    const col = collection(db, STUDIO_FORMS_COLLECTION);
    const q = includeClosed
      ? query(col, limit(30))
      : query(col, where('isOpen', '==', true), limit(30));
    const snap = await getDocs(q);
    return sortStudioForms(
      snap.docs.map((d) => docToStudioForm(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STUDIO_FORMS_COLLECTION);
  }
}

export async function createStudioForm(
  adminUid: string,
  input: StudioFormInput
): Promise<StudioFormDefinition> {
  const id = generateFormId();
  const payload = {
    title: clampText(input.title, STUDIO_FORM_LIMITS.titleMax),
    kind: input.kind,
    description: clampText(input.description, STUDIO_FORM_LIMITS.descriptionMax),
    deadlineText: clampText(input.deadlineText, STUDIO_FORM_LIMITS.deadlineTextMax),
    bodyLabel: clampText(input.bodyLabel, STUDIO_FORM_LIMITS.bodyLabelMax) || '本文・コメント',
    bodyPlaceholder: clampText(input.bodyPlaceholder, STUDIO_FORM_LIMITS.bodyPlaceholderMax),
    askKeyword: Boolean(input.askKeyword),
    keywordLabel: input.askKeyword
      ? clampText(input.keywordLabel, STUDIO_FORM_LIMITS.keywordLabelMax) || '合言葉・キーワード'
      : '',
    askAddress: Boolean(input.askAddress),
    requireEmail: Boolean(input.requireEmail),
    isOpen: Boolean(input.isOpen),
    sortOrder: clampSortOrder(input.sortOrder),
    createdBy: clampText(adminUid, STUDIO_FORM_LIMITS.createdByMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `${STUDIO_FORMS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, STUDIO_FORMS_COLLECTION, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowMs = Date.now();
  return {
    id,
    isBuiltIn: false,
    title: payload.title,
    kind: payload.kind,
    description: payload.description,
    deadlineText: payload.deadlineText,
    bodyLabel: payload.bodyLabel,
    bodyPlaceholder: payload.bodyPlaceholder,
    askSubject: false,
    askKeyword: payload.askKeyword,
    keywordLabel: payload.keywordLabel,
    askAddress: payload.askAddress,
    requireEmail: payload.requireEmail,
    isOpen: payload.isOpen,
    sortOrder: payload.sortOrder,
    createdBy: payload.createdBy,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export async function updateStudioForm(id: string, input: StudioFormInput): Promise<void> {
  const payload = {
    title: clampText(input.title, STUDIO_FORM_LIMITS.titleMax),
    kind: input.kind,
    description: clampText(input.description, STUDIO_FORM_LIMITS.descriptionMax),
    deadlineText: clampText(input.deadlineText, STUDIO_FORM_LIMITS.deadlineTextMax),
    bodyLabel: clampText(input.bodyLabel, STUDIO_FORM_LIMITS.bodyLabelMax) || '本文・コメント',
    bodyPlaceholder: clampText(input.bodyPlaceholder, STUDIO_FORM_LIMITS.bodyPlaceholderMax),
    askKeyword: Boolean(input.askKeyword),
    keywordLabel: input.askKeyword
      ? clampText(input.keywordLabel, STUDIO_FORM_LIMITS.keywordLabelMax) || '合言葉・キーワード'
      : '',
    askAddress: Boolean(input.askAddress),
    requireEmail: Boolean(input.requireEmail),
    isOpen: Boolean(input.isOpen),
    sortOrder: clampSortOrder(input.sortOrder),
    updatedAt: serverTimestamp(),
  };

  const path = `${STUDIO_FORMS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, STUDIO_FORMS_COLLECTION, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleStudioFormOpen(id: string, isOpen: boolean): Promise<void> {
  const path = `${STUDIO_FORMS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, STUDIO_FORMS_COLLECTION, id), {
      isOpen,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudioForm(id: string): Promise<void> {
  const path = `${STUDIO_FORMS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, STUDIO_FORMS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
