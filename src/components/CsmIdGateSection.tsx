import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  QrCode,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useCsmAuth } from '../contexts/CsmAuthContext';
import { playChime, playGateBeep } from '../lib/audio';
import { processAvatarUpload } from '../lib/avatarUpload';
import {
  AVATAR_COLORS,
  CSM_PROFILE_LIMITS,
  FAVORITE_LINES,
  generateCsmIdCode,
  sanitizeHttpsUrl,
  suggestHandle,
  validateProfileForm,
  type AvatarColor,
  type CardTheme,
  type CsmProfileFormInput,
  type FavoriteLine,
} from '../lib/csmProfileSchema';
import { LINE_LABELS } from '../lib/portalData';
import { CsmIdAvatar } from './CsmIdAvatar';
import { CsmPassportCard } from './CsmPassportCard';

interface CsmIdGateSectionProps {
  onNotify: (title: string, message: string, linkUrl?: string, linkLabel?: string) => void;
}

const AVATAR_COLOR_OPTIONS: { value: AvatarColor; label: string; swatch: string }[] = [
  { value: 'cyan', label: 'シアン', swatch: 'bg-sky-500' },
  { value: 'orange', label: 'オレンジ', swatch: 'bg-orange-500' },
  { value: 'green', label: 'グリーン', swatch: 'bg-emerald-500' },
  { value: 'yellow', label: 'イエロー', swatch: 'bg-amber-400' },
  { value: 'blue', label: 'ブルー', swatch: 'bg-blue-600' },
];

const CARD_THEME_OPTIONS: { value: CardTheme; label: string; preview: string }[] = [
  { value: 'shinkansen', label: '新幹線ブルー', preview: 'from-slate-900 to-shinkansen-blue' },
  { value: 'midnight', label: 'ミッドナイト', preview: 'from-slate-950 to-slate-700' },
  { value: 'amber', label: 'アンバー', preview: 'from-slate-900 to-amber-800' },
  { value: 'emerald', label: 'エメラルド', preview: 'from-slate-900 to-emerald-800' },
];

function createEmptyForm(
  displayName = '',
  handle = '',
  photoURL = ''
): CsmProfileFormInput {
  return {
    displayName: displayName.slice(0, CSM_PROFILE_LIMITS.displayNameMax),
    handle: handle.slice(0, CSM_PROFILE_LIMITS.handleMax),
    bio: '',
    roleTitle: 'クリエイター',
    homeStation: '',
    avatarColor: 'cyan',
    cardTheme: 'shinkansen',
    favoriteLine: 'id',
    photoURL: sanitizeHttpsUrl(photoURL, CSM_PROFILE_LIMITS.photoURLMax),
    links: '',
  };
}

export function CsmIdGateSection({ onNotify }: CsmIdGateSectionProps) {
  const {
    authReady,
    user,
    profile,
    privateInfo,
    loadingAccount,
    busy,
    authError,
    clearAuthError,
    signInWithCsmId,
    signOutCsmId,
    createProfile,
    saveProfile,
    toggleGateCheckIn,
    removeProfile,
  } = useCsmAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [form, setForm] = useState<CsmProfileFormInput>(() => createEmptyForm());
  const [errors, setErrors] = useState<Partial<Record<keyof CsmProfileFormInput, string>>>({});
  const [guestGatePreview, setGuestGatePreview] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [dragOverAvatar, setDragOverAvatar] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user) {
      setIsEditing(false);
      setErrors({});
      return;
    }

    if (profile) {
      setForm({
        displayName: profile.displayName,
        handle: profile.handle,
        bio: profile.bio,
        roleTitle: profile.roleTitle,
        homeStation: profile.homeStation,
        avatarColor: profile.avatarColor,
        cardTheme: profile.cardTheme,
        favoriteLine: profile.favoriteLine,
        photoURL: profile.photoURL,
        links: profile.links,
      });
    } else if (!loadingAccount) {
      setForm(
        createEmptyForm(
          user.displayName ?? '',
          suggestHandle(user.email, user.uid),
          user.photoURL ?? ''
        )
      );
    }
    setErrors({});
  }, [user, profile, loadingAccount]);

  const updateField = <K extends keyof CsmProfileFormInput>(
    key: K,
    value: CsmProfileFormInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleAvatarFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.photoURL;
      return next;
    });
    try {
      const dataUrl = await processAvatarUpload(file);
      updateField('photoURL', dataUrl);
      playChime();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : '画像のアップロードに失敗しました。';
      setErrors((prev) => ({ ...prev, photoURL: message }));
      playGateBeep(false);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleAvatarFile(e.target.files?.[0]);
  };

  const handleAvatarDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverAvatar(false);
    void handleAvatarFile(e.dataTransfer.files?.[0]);
  };

  const handleSignIn = async () => {
    playChime();
    const ok = await signInWithCsmId();
    if (ok) {
      playGateBeep(true);
    }
  };

  const handleSignOut = async () => {
    playChime();
    await signOutCsmId();
  };

  const handleCardTouch = async () => {
    if (!user || !profile) {
      const next = !guestGatePreview;
      setGuestGatePreview(next);
      playGateBeep(next);
      return;
    }

    try {
      const checkedIn = await toggleGateCheckIn();
      playGateBeep(checkedIn);
    } catch {
      playGateBeep(false);
    }
  };

  const handleCreateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors = validateProfileForm(form);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      playGateBeep(false);
      return;
    }

    try {
      await createProfile(form);
      playGateBeep(true);
      onNotify(
        'CSM-IDを発行しました',
        'Googleアカウント（CSM-ID）とマイプロフィールの作成が完了し、自動改札を通過しました。'
      );
    } catch {
      playGateBeep(false);
    }
  };

  const handleUpdateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors = validateProfileForm(form);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      playGateBeep(false);
      return;
    }

    try {
      await saveProfile(form);
      setIsEditing(false);
      playGateBeep(true);
      onNotify('プロフィールを更新しました', 'CSM-IDの登録情報を保存しました。');
    } catch {
      playGateBeep(false);
    }
  };

  const handleConfirmDelete = async () => {
    try {
      await removeProfile();
      setConfirmDeleteOpen(false);
      setIsEditing(false);
      playChime();
      onNotify(
        'プロフィールを削除しました',
        'CSM-IDの登録プロフィールを削除しました。Googleアカウントはログイン中のため、いつでも再作成できます。'
      );
    } catch {
      playGateBeep(false);
    }
  };

  const previewCode = profile
    ? profile.csmIdCode
    : user
      ? generateCsmIdCode(user.uid)
      : 'CSM-未発行';

  const isCreatingMode = Boolean(user && !loadingAccount && !profile);
  const showForm = isCreatingMode || isEditing;
  const activeCheckedIn = profile ? profile.isGateCheckedIn : guestGatePreview;

  return (
    <section className="space-y-6">
      <div className="relative overflow-hidden bg-white p-5 csm-leaf border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <img
          src="/assets/aistudio/___________f93de22f.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="hidden sm:block absolute -right-10 -bottom-12 w-44 h-auto opacity-[0.08] pointer-events-none select-none"
        />
        <div className="flex items-center gap-4 relative z-10">
          <div className="p-2.5 bg-sky-50 border border-sky-200 text-sky-700 csm-leaf-sm shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <img
                src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                alt="CSM-ID"
                referrerPolicy="no-referrer"
                className="h-6 md:h-7 w-auto object-contain"
              />
              <span className="text-xs text-slate-500">· 3番線 自動改札口</span>
            </div>
            <p className="text-xs text-slate-600">
              Googleアカウント（CSM-ID）でログインし、デジタルパスポートとプロフィールを作成・管理
            </p>
          </div>
        </div>

        {user && (
          <div className="flex items-center gap-2 shrink-0 relative z-10">
            {profile && !isEditing && (
              <button
                type="button"
                onClick={() => {
                  playChime();
                  setIsEditing(true);
                }}
                disabled={busy}
                className="bg-slate-50 hover:bg-sky-50 text-slate-800 border border-slate-200 hover:border-sky-300 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5 text-sky-700" />
                編集
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              ログアウト
            </button>
          </div>
        )}
      </div>

      {authError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-3 text-xs text-red-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{authError}</span>
          </div>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label="エラーを閉じる"
            className="text-red-500 hover:text-red-800 p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!authReady || loadingAccount ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 h-56 rounded-2xl bg-slate-100 border border-slate-200 animate-pulse" />
          <div className="lg:col-span-7 h-56 rounded-2xl bg-slate-100 border border-slate-200 animate-pulse" />
        </div>
      ) : !user ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col items-center justify-center gap-4 bg-slate-50/90 border border-slate-200 csm-leaf p-6">
            <p className="text-xs text-slate-600">
              ICカードをタップして改札音をプレビューできます
            </p>
            <CsmPassportCard
              displayName="GUEST"
              csmIdCode="ログイン後に自動発行"
              roleTitle="未登録"
              homeStation=""
              avatarColor="cyan"
              cardTheme="shinkansen"
              favoriteLine="id"
              isGateCheckedIn={guestGatePreview}
              interactive
              onTouch={handleCardTouch}
            />
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 csm-leaf p-6 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs font-bold text-slate-700">自動改札機ディスプレイ</span>
                <span
                  className={`text-xs font-bold ${
                    guestGatePreview ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {guestGatePreview ? 'プレビュー通過' : '扉切（未認証）'}
                </span>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-6 text-center space-y-3">
                <div className="flex justify-center">
                  {guestGatePreview ? (
                    <CheckCircle2 className="w-10 h-10 text-led-cyan" />
                  ) : (
                    <ShieldAlert className="w-10 h-10 text-slate-400" />
                  )}
                </div>
                <div className="font-dot text-lg font-bold text-white">
                  {guestGatePreview
                    ? '改札プレビュー：通過OK'
                    : 'CSM-ID（Googleアカウント）で入場してください'}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
                  Googleアカウントでログインすると、あなた専用のCSM-ID番号が自動発行され、表示名・ハンドル・拠点駅・カードデザインを設定したマイプロフィールを保存できます。
                </p>
              </div>

              <button
                type="button"
                onClick={handleSignIn}
                disabled={busy}
                className="w-full bg-csm-cyan hover:bg-sky-500 disabled:opacity-60 text-slate-950 font-bold py-3 px-5 csm-leaf-sm text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy ? '認証中...' : 'GoogleアカウントでCSM-IDを作成 / ログイン'}</span>
              </button>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-700">CSM-IDでできること</h4>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                  固有のCSM-IDパスポート自動発行
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                  プロフィール情報・カードテーマの保存
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                  自動改札チェックイン状態の保持
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                  メールアドレス等の非公開分離保護
                </li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="flex flex-col items-center gap-3 bg-slate-50/90 border border-slate-200 csm-leaf p-5">
              <div className="w-full flex items-center justify-between text-xs text-slate-600 px-1">
                <span>{isCreatingMode ? '発行プレビュー' : 'マイ CSM-ID パスポート'}</span>
                <span className={activeCheckedIn ? 'text-emerald-700 font-bold' : 'text-slate-500'}>
                  {activeCheckedIn ? '入場済' : '未入場'}
                </span>
              </div>

              <CsmPassportCard
                displayName={showForm ? form.displayName : profile?.displayName ?? ''}
                handle={showForm ? form.handle : profile?.handle}
                csmIdCode={previewCode}
                roleTitle={showForm ? form.roleTitle : profile?.roleTitle}
                homeStation={showForm ? form.homeStation : profile?.homeStation}
                avatarColor={showForm ? form.avatarColor : profile?.avatarColor ?? 'cyan'}
                cardTheme={showForm ? form.cardTheme : profile?.cardTheme ?? 'shinkansen'}
                favoriteLine={showForm ? form.favoriteLine : profile?.favoriteLine ?? 'id'}
                photoURL={showForm ? form.photoURL : profile?.photoURL}
                isGateCheckedIn={activeCheckedIn}
                interactive={!isCreatingMode}
                busy={busy}
                onTouch={handleCardTouch}
              />

              {!isCreatingMode && (
                <p className="text-[11px] text-slate-500 text-center">
                  カードをクリックすると改札タッチ（入場 / 出場）を切り替え・保存できます
                </p>
              )}
            </div>

            <div className="bg-white border border-slate-200 csm-leaf p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 border-b border-slate-100 pb-2.5">
                <Lock className="w-3.5 h-3.5 text-sky-700" />
                Googleアカウント連携情報（非公開）
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">メールアドレス</dt>
                  <dd className="text-slate-900 font-sans truncate">
                    {privateInfo?.email || user.email || '未設定'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">確認状態</dt>
                  <dd className={user.emailVerified ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                    {user.emailVerified ? '本人確認済' : '未確認'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">パスID</dt>
                  <dd className="text-sky-700 font-clock tabular-nums font-medium">{previewCode}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 csm-leaf p-6 shadow-xs">
            {showForm ? (
              <form
                onSubmit={isCreatingMode ? handleCreateSubmit : handleUpdateSubmit}
                noValidate
                className="space-y-5"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
                  <div className="flex items-center gap-2">
                    {isCreatingMode ? (
                      <UserPlus className="w-5 h-5 text-sky-700" />
                    ) : (
                      <Pencil className="w-5 h-5 text-sky-700" />
                    )}
                    <h4 className="font-bold text-base text-slate-900">
                      {isCreatingMode ? 'CSM-ID プロフィール作成' : 'プロフィール編集'}
                    </h4>
                  </div>
                  {!isCreatingMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setErrors({});
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer px-2 py-1"
                    >
                      キャンセル
                    </button>
                  )}
                </div>

                {isCreatingMode && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Googleアカウントの認証が完了しました。パスポートに表示するプロフィール情報を入力して「CSM-IDを発行」を押してください。
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="csm-display-name" className="text-slate-800 font-medium">
                        表示名 <span className="text-red-600">*</span>
                      </label>
                      <span className="text-slate-500 tabular-nums">
                        {form.displayName.length}/{CSM_PROFILE_LIMITS.displayNameMax}
                      </span>
                    </div>
                    <input
                      id="csm-display-name"
                      type="text"
                      maxLength={CSM_PROFILE_LIMITS.displayNameMax}
                      value={form.displayName}
                      onChange={(e) => updateField('displayName', e.target.value)}
                      placeholder="例: 眞凛 太郎"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                    />
                    {errors.displayName && (
                      <p className="text-xs text-red-600">{errors.displayName}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="csm-handle" className="text-slate-800 font-medium">
                        CSMハンドル <span className="text-red-600">*</span>
                      </label>
                      <span className="text-slate-500 tabular-nums">
                        {form.handle.length}/{CSM_PROFILE_LIMITS.handleMax}
                      </span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-sans">
                        @
                      </span>
                      <input
                        id="csm-handle"
                        type="text"
                        maxLength={CSM_PROFILE_LIMITS.handleMax}
                        value={form.handle}
                        onChange={(e) => updateField('handle', e.target.value)}
                        placeholder="marin_member"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-7 pr-3 py-2.5 text-sm font-sans text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                      />
                    </div>
                    {errors.handle && <p className="text-xs text-red-600">{errors.handle}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="csm-role" className="block text-xs text-slate-800 font-medium">
                      肩書き / 役割
                    </label>
                    <input
                      id="csm-role"
                      type="text"
                      maxLength={CSM_PROFILE_LIMITS.roleTitleMax}
                      value={form.roleTitle}
                      onChange={(e) => updateField('roleTitle', e.target.value)}
                      placeholder="例: デザイナー / 開発者"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                    />
                    {errors.roleTitle && <p className="text-xs text-red-600">{errors.roleTitle}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="csm-station" className="block text-xs text-slate-800 font-medium">
                      活動エリア / 拠点
                    </label>
                    <input
                      id="csm-station"
                      type="text"
                      maxLength={CSM_PROFILE_LIMITS.homeStationMax}
                      value={form.homeStation}
                      onChange={(e) => updateField('homeStation', e.target.value)}
                      placeholder="例: オンライン"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                    />
                    {errors.homeStation && (
                      <p className="text-xs text-red-600">{errors.homeStation}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="csm-bio" className="text-slate-800 font-medium">
                      自己紹介
                    </label>
                    <span className="text-slate-500 tabular-nums">
                      {form.bio.length}/{CSM_PROFILE_LIMITS.bioMax}
                    </span>
                  </div>
                  <textarea
                    id="csm-bio"
                    rows={3}
                    maxLength={CSM_PROFILE_LIMITS.bioMax}
                    value={form.bio}
                    onChange={(e) => updateField('bio', e.target.value)}
                    placeholder="活動内容や好きな路線、スタジオへのメッセージなどを記入してください。"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                  />
                  {errors.bio && <p className="text-xs text-red-600">{errors.bio}</p>}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="csm-line" className="block text-xs text-slate-800 font-medium">
                      よく利用する路線
                    </label>
                    <select
                      id="csm-line"
                      value={form.favoriteLine}
                      onChange={(e) => updateField('favoriteLine', e.target.value as FavoriteLine)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:bg-white"
                    >
                      {FAVORITE_LINES.map((line) => (
                        <option key={line} value={line}>
                          {LINE_LABELS[line].track}：{LINE_LABELS[line].name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="csm-links" className="block text-xs text-slate-800 font-medium">
                      Webサイト / SNS URL (https://)
                    </label>
                    <input
                      id="csm-links"
                      type="url"
                      maxLength={CSM_PROFILE_LIMITS.linksMax}
                      value={form.links}
                      onChange={(e) => updateField('links', e.target.value)}
                      placeholder="https://example.com"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                    />
                    {errors.links && <p className="text-xs text-red-600">{errors.links}</p>}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <span className="block text-xs text-slate-800 font-medium">
                    アイコン画像
                  </span>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverAvatar(true);
                    }}
                    onDragLeave={() => setDragOverAvatar(false)}
                    onDrop={handleAvatarDrop}
                    className={`flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl border-2 border-dashed transition-colors ${
                      dragOverAvatar
                        ? 'border-csm-cyan bg-csm-cyan-soft/70'
                        : 'border-slate-300 bg-slate-50/70'
                    }`}
                  >
                    <CsmIdAvatar
                      name={form.displayName || user?.displayName || 'C'}
                      photoURL={form.photoURL}
                      color={form.avatarColor}
                      size="lg"
                    />

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleFileInputChange}
                          className="sr-only"
                          aria-label="アイコン画像を選択"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingAvatar || busy}
                          className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold px-3.5 py-2 rounded-lg text-xs transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingAvatar ? '変換中...' : '画像をアップロード'}</span>
                        </button>

                        {user?.photoURL && form.photoURL !== user.photoURL && (
                          <button
                            type="button"
                            onClick={() =>
                              updateField(
                                'photoURL',
                                sanitizeHttpsUrl(
                                  user.photoURL ?? '',
                                  CSM_PROFILE_LIMITS.photoURLHttpsMax
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Google画像に戻す</span>
                          </button>
                        )}

                        {form.photoURL && (
                          <button
                            type="button"
                            onClick={() => updateField('photoURL', '')}
                            className="inline-flex items-center gap-1 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-600 hover:text-red-600 font-medium px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>外す</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          PNG / JPEG / WebP / GIF（ドラッグ&ドロップ対応・自動で正方形に最適化）
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowUrlInput((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-sky-700 hover:underline cursor-pointer shrink-0 font-medium"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>{showUrlInput ? 'URL入力を閉じる' : 'URLで指定'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {showUrlInput && (
                    <input
                      id="csm-photo"
                      type="url"
                      maxLength={CSM_PROFILE_LIMITS.photoURLHttpsMax}
                      value={form.photoURL.startsWith('data:') ? '' : form.photoURL}
                      onChange={(e) => updateField('photoURL', e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
                    />
                  )}
                  {errors.photoURL && <p className="text-xs text-red-600">{errors.photoURL}</p>}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
                  <div className="space-y-2">
                    <span className="block text-xs text-slate-800 font-medium">
                      パスポートデザイン
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {CARD_THEME_OPTIONS.map((opt) => {
                        const selected = form.cardTheme === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateField('cardTheme', opt.value)}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                              selected
                                ? 'border-sky-600 bg-sky-50 text-sky-900 font-bold'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-sm bg-gradient-to-br ${opt.preview} border border-black/10 shrink-0`}
                            />
                            <span className="truncate">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs text-slate-800 font-medium">
                      アバター代替カラー
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_COLOR_OPTIONS.filter((opt) => AVATAR_COLORS.includes(opt.value)).map(
                        (opt) => {
                          const selected = form.avatarColor === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => updateField('avatarColor', opt.value)}
                              aria-label={`アバターカラー ${opt.label}`}
                              title={opt.label}
                              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                                selected
                                  ? 'border-sky-600 bg-sky-50 text-sky-900 font-bold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                              }`}
                            >
                              <span className={`w-3 h-3 rounded-full ${opt.swatch}`} />
                              <span>{opt.label}</span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                  {!isCreatingMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setErrors({});
                      }}
                      className="px-4 py-2.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
                    >
                      戻る
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-6 py-2.5 rounded-lg text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {busy
                        ? '保存中...'
                        : isCreatingMode
                          ? 'CSM-IDを発行して保存'
                          : '変更を保存'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              profile && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 gap-3">
                    <div>
                      <h4 className="font-bold text-base text-slate-900">
                        登録プロフィール情報
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 font-sans">
                        CSM-ID：<span className="font-clock tracking-wider">{profile.csmIdCode}</span>
                      </p>
                    </div>
                    <span className="text-xs font-bold text-emerald-700">
                      {profile.isGateCheckedIn ? '改札通過済' : '出場中'}
                    </span>
                  </div>

                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 py-3">
                      <dt className="text-slate-500 shrink-0">表示名</dt>
                      <dd className="text-slate-900 font-bold">{profile.displayName}</dd>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 py-3">
                      <dt className="text-slate-500 shrink-0">CSMハンドル</dt>
                      <dd className="font-sans text-sky-700 font-medium">@{profile.handle}</dd>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 py-3">
                      <dt className="text-slate-500 shrink-0">肩書き / 役割</dt>
                      <dd className="text-slate-800">{profile.roleTitle || '未設定'}</dd>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 py-3">
                      <dt className="text-slate-500 shrink-0">活動エリア / 拠点</dt>
                      <dd className="text-slate-800">{profile.homeStation || '未設定'}</dd>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 py-3">
                      <dt className="text-slate-500 shrink-0">よく利用する路線</dt>
                      <dd className="text-slate-800">
                        {LINE_LABELS[profile.favoriteLine].track}：
                        {LINE_LABELS[profile.favoriteLine].name}
                      </dd>
                    </div>
                    <div className="py-3 space-y-1.5">
                      <dt className="text-slate-500">自己紹介</dt>
                      <dd className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                        {profile.bio || 'まだ自己紹介が登録されていません。'}
                      </dd>
                    </div>
                    {profile.links && (
                      <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 py-3">
                        <dt className="text-slate-500 shrink-0">Webサイト / SNS</dt>
                        <dd className="truncate">
                          <a
                            href={profile.links}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-700 hover:underline break-all"
                          >
                            <span>{profile.links}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      disabled={busy}
                      className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1.5 px-3 py-2 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      プロフィールを削除
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playChime();
                        setIsEditing(true);
                      }}
                      disabled={busy}
                      className="px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                      プロフィールを編集
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-red-200 rounded-xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h4 className="font-bold text-base text-slate-900">プロフィールを削除しますか？</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              保存されているCSM-IDのプロフィール情報と改札チェックイン履歴を削除します。この操作は取り消せません。
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={busy}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={busy}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              >
                {busy ? '削除中...' : '削除する'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
