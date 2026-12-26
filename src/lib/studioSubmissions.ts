import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const STUDIO_SUBMISSIONS_COLLECTION = 'studioSubmissions';

export type SubmissionKind = 'message' | 'inquiry' | 'present';
export type SubmissionStatus = 'new' | 'read' | 'replied' | 'archived';

// Mirrors firebase-blueprint.json StudioSubmission constraints verbatim.
export const SUBMISSION_LIMITS = {
  uidMax: 128,
  csmIdCodeMax: 13,
  formIdMax: 64,
  nameMin: 1,
  nameMax: 60,
  emailMax: 254,
  subjectMax: 100,
  bodyMin: 1,
  bodyMax: 1200,
  keywordMax: 100,
  addressMax: 200,
} as const;

export const SUBMISSION_PATTERNS = {
  csmIdCode: /^(|CSM-[0-9]{4}-[A-Z0-9]{4})$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export const SUBMISSION_KIND_LABELS: Record<
  SubmissionKind,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  message: {
    label: '応援メッセージ',
    shortLabel: 'メッセージ',
    description: '感想・リクエスト・応援コメントをお送りいただけます（メール任意）',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  inquiry: {
    label: 'お問い合わせ',
    shortLabel: 'お問い合わせ',
    description: '制作のご相談・不具合報告・各種ご連絡はこちら',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  present: {
    label: 'プレゼント応募',
    shortLabel: 'プレゼント',
    description: '実施中の企画・プレゼントキャンペーンへの応募フォーム',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
  },
};

export const SUBMISSION_STATUS_LABELS: Record<
  SubmissionStatus,
  { label: string; badgeClass: string }
> = {
  new: { label: '受付済み', badgeClass: 'bg-sky-100 text-sky-800 border-sky-300' },
  read: { label: '確認済み', badgeClass: 'bg-slate-100 text-slate-700 border-slate-300' },
  replied: { label: '返信済み', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
  archived: { label: '完了', badgeClass: 'bg-neutral-100 text-neutral-500 border-neutral-200' },
};

export interface StudioSubmission {
  id: string;
  uid: string;
  csmIdCode: string;
  formId: string;
  kind: SubmissionKind;
  status: SubmissionStatus;
  name: string;
  email: string;
  subject: string;
  body: string;
  keyword: string;
  address: string;
  agreedToPolicy: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudioSubmissionInput {
  formId: string;
  kind: SubmissionKind;
  name: string;
  email: string;
  subject: string;
  body: string;
  keyword: string;
  address: string;
  agreedToPolicy: boolean;
}

export interface SubmissionValidationOptions {
  requireEmail?: boolean;
  requireSubject?: boolean;
  keepKeyword?: boolean;
  keepAddress?: boolean;
}

function clampText(raw: string | undefined | null, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

function tsToMs(val: unknown): number {
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

function generateSubmissionId(): string {
  const rand = new Uint8Array(9);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(rand);
  } else {
    for (let i = 0; i < rand.length; i += 1) {
      rand[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `sub_${Date.now().toString(36)}_${hex}`;
}

export function formatReceiptCode(submissionId: string): string {
  const clean = submissionId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean.slice(-8) || 'CSMFORM';
}

export function validateSubmissionInput(
  input: StudioSubmissionInput,
  options?: SubmissionValidationOptions
): string | null {
  const name = input.name.trim();
  const email = input.email.trim();
  const subject = input.subject.trim();
  const body = input.body.trim();
  const keyword = input.keyword.trim();
  const address = input.address.trim();

  const requireEmail = options?.requireEmail ?? input.kind !== 'message';
  const requireSubject = options?.requireSubject ?? (input.kind === 'inquiry' || input.kind === 'present');

  if (name.length < SUBMISSION_LIMITS.nameMin || name.length > SUBMISSION_LIMITS.nameMax) {
    return `お名前（ニックネーム）は1〜${SUBMISSION_LIMITS.nameMax}文字で入力してください。`;
  }

  if (requireEmail) {
    if (!email || !SUBMISSION_PATTERNS.email.test(email)) {
      return '有効なメールアドレスを入力してください。';
    }
  } else if (email && !SUBMISSION_PATTERNS.email.test(email)) {
    return 'メールアドレスの形式をご確認ください（不要な場合は空欄のままでOKです）。';
  }
  if (email.length > SUBMISSION_LIMITS.emailMax) {
    return `メールアドレスは${SUBMISSION_LIMITS.emailMax}文字以内で入力してください。`;
  }

  if (requireSubject && !subject) {
    return input.kind === 'present'
      ? '応募する企画・キャンペーン名を入力してください。'
      : 'お問い合わせの件名を入力してください。';
  }
  if (subject.length > SUBMISSION_LIMITS.subjectMax) {
    return `件名・企画名は${SUBMISSION_LIMITS.subjectMax}文字以内で入力してください。`;
  }

  if (body.length < SUBMISSION_LIMITS.bodyMin || body.length > SUBMISSION_LIMITS.bodyMax) {
    return `本文・メッセージは1〜${SUBMISSION_LIMITS.bodyMax}文字で入力してください。`;
  }
  if (keyword.length > SUBMISSION_LIMITS.keywordMax) {
    return `合言葉・キーワードは${SUBMISSION_LIMITS.keywordMax}文字以内で入力してください。`;
  }
  if (address.length > SUBMISSION_LIMITS.addressMax) {
    return `お届け先情報は${SUBMISSION_LIMITS.addressMax}文字以内で入力してください。`;
  }
  if (!input.agreedToPolicy) {
    return 'プライバシーポリシー・利用規約への同意にチェックを入れてください。';
  }
  return null;
}

function docToSubmission(id: string, data: Record<string, unknown>): StudioSubmission {
  const kindRaw = data.kind;
  const kind: SubmissionKind =
    kindRaw === 'message' || kindRaw === 'inquiry' || kindRaw === 'present'
      ? kindRaw
      : 'inquiry';
  const statusRaw = data.status;
  const status: SubmissionStatus =
    statusRaw === 'new' ||
    statusRaw === 'read' ||
    statusRaw === 'replied' ||
    statusRaw === 'archived'
      ? statusRaw
      : 'new';

  return {
    id,
    uid: String(data.uid ?? ''),
    csmIdCode: String(data.csmIdCode ?? ''),
    formId: String(data.formId ?? ''),
    kind,
    status,
    name: String(data.name ?? ''),
    email: String(data.email ?? ''),
    subject: String(data.subject ?? ''),
    body: String(data.body ?? ''),
    keyword: String(data.keyword ?? ''),
    address: String(data.address ?? ''),
    agreedToPolicy: Boolean(data.agreedToPolicy),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export async function createStudioSubmission(
  uid: string,
  csmIdCode: string | null | undefined,
  input: StudioSubmissionInput,
  options?: { keepKeyword?: boolean; keepAddress?: boolean }
): Promise<StudioSubmission> {
  const id = generateSubmissionId();
  const safeCode =
    csmIdCode && SUBMISSION_PATTERNS.csmIdCode.test(csmIdCode) ? csmIdCode : '';
  const keepKeyword = options?.keepKeyword ?? input.kind === 'present';
  const keepAddress = options?.keepAddress ?? input.kind === 'present';

  const payload = {
    uid: clampText(uid, SUBMISSION_LIMITS.uidMax),
    csmIdCode: safeCode,
    formId: clampText(input.formId, SUBMISSION_LIMITS.formIdMax) || 'default-inquiry',
    kind: input.kind,
    status: 'new' as const,
    name: clampText(input.name, SUBMISSION_LIMITS.nameMax),
    email: clampText(input.email, SUBMISSION_LIMITS.emailMax),
    subject: clampText(input.subject, SUBMISSION_LIMITS.subjectMax),
    body: clampText(input.body, SUBMISSION_LIMITS.bodyMax),
    keyword: keepKeyword ? clampText(input.keyword, SUBMISSION_LIMITS.keywordMax) : '',
    address: keepAddress ? clampText(input.address, SUBMISSION_LIMITS.addressMax) : '',
    agreedToPolicy: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `${STUDIO_SUBMISSIONS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, STUDIO_SUBMISSIONS_COLLECTION, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowMs = Date.now();
  return {
    id,
    uid: payload.uid,
    csmIdCode: payload.csmIdCode,
    formId: payload.formId,
    kind: payload.kind,
    status: 'new',
    name: payload.name,
    email: payload.email,
    subject: payload.subject,
    body: payload.body,
    keyword: payload.keyword,
    address: payload.address,
    agreedToPolicy: true,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export async function fetchMySubmissions(uid: string): Promise<StudioSubmission[]> {
  try {
    const q = query(
      collection(db, STUDIO_SUBMISSIONS_COLLECTION),
      where('uid', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToSubmission(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STUDIO_SUBMISSIONS_COLLECTION);
  }
}

export async function fetchAllSubmissions(): Promise<StudioSubmission[]> {
  try {
    const q = query(
      collection(db, STUDIO_SUBMISSIONS_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToSubmission(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STUDIO_SUBMISSIONS_COLLECTION);
  }
}

export async function updateSubmissionStatus(
  id: string,
  status: SubmissionStatus
): Promise<void> {
  const path = `${STUDIO_SUBMISSIONS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, STUDIO_SUBMISSIONS_COLLECTION, id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubmission(id: string): Promise<void> {
  const path = `${STUDIO_SUBMISSIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, STUDIO_SUBMISSIONS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function formatSubmissionDate(ms: number): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}
