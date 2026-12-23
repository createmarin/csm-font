import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const HUB_URL = new URL('/', import.meta.url).toString();
const CONFIG_URL = new URL('/api/bilog-widget-config', import.meta.url).toString();
const CSM_ID_LOGO_URL = new URL('/assets/aistudio/CSM-ID_______3c9593d1.png', import.meta.url).toString();
const CSM_HUB_LOGO_URL = new URL('/assets/aistudio/CSM-Hub____bc7a083d.png', import.meta.url).toString();
const LEAF_SHAPE_URL = new URL('/assets/aistudio/___________f93de22f.png', import.meta.url).toString();
const NUMERIC_ID_PATTERN = /^[0-9]{1,32}$/;
const HTTPS_URL_PATTERN = /^https:\/\/[^\s]+$/;
const PHOTO_URL_PATTERN = /^(https:\/\/[^\s]+|data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+)$/;

const HEART_SVG_OUTLINE =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;">' +
  '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>' +
  '</svg>';

const HEART_SVG_FILLED =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style="display:block;">' +
  '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' +
  '</svg>';

const AVATAR_COLOR_MAP = {
  cyan: '#00b8d9',
  orange: '#f97316',
  green: '#10b981',
  yellow: '#eab308',
  blue: '#2563eb',
};

function clampText(raw, maxLen) {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeHttpsUrl(raw, maxLen) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  return HTTPS_URL_PATTERN.test(trimmed) ? trimmed : '';
}

function normalizePost(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const articleId = String(raw.articleId ?? '').trim();
  if (!NUMERIC_ID_PATTERN.test(articleId)) return null;
  const link = sanitizeHttpsUrl(raw.link, 400);
  if (!link) return null;
  const title = clampText(raw.title, 200) || '無題';
  return {
    articleId,
    title,
    link,
    excerpt: clampText(raw.excerpt, 320),
    date: clampText(raw.date, 20),
    category: clampText(raw.category, 60),
    thumbnailUrl: sanitizeHttpsUrl(raw.thumbnailUrl, 500),
  };
}

function logFirestoreError(error, operationType, path, user) {
  console.error(
    'CSM-Hub Widget Firestore Error:',
    JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
      operationType,
      path,
      userId: user?.uid ?? null,
    })
  );
}

function formatFriendlyAuthError(error) {
  const code = error?.code ?? '';
  if (code === 'auth/popup-closed-by-user') {
    return 'ログイン画面が閉じられました。';
  }
  if (code === 'auth/popup-blocked') {
    return 'ポップアップがブロックされました。ブラウザ設定をご確認ください。';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Firebaseの承認済みドメインに bilog.csmarin.com を追加してください。';
  }
  return 'ログインに失敗しました。時間をおいてお試しください。';
}

function injectDefaultStyles() {
  if (document.getElementById('csm-bilog-widget-style')) return;
  const style = document.createElement('style');
  style.id = 'csm-bilog-widget-style';
  style.textContent = `
    .sns-share-buttons a.koresuki-share-button {
      background-color: #ffffff;
      color: #0a0a0a;
      border: 1px solid #0a0a0a;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
    }
    .sns-share-buttons a.koresuki-share-button:hover {
      background-color: #f5f5f5;
      color: #0a0a0a;
    }
    .sns-share-buttons a.koresuki-share-button.is-saved {
      background-color: #0a0a0a !important;
      color: #ffffff !important;
      border-color: #0a0a0a !important;
    }
    .sns-share-buttons a.koresuki-share-button.is-saved:hover {
      background-color: #262626 !important;
      color: #ffffff !important;
    }
    .sns-share-buttons a.koresuki-share-button.is-busy {
      opacity: 0.6;
      pointer-events: none;
    }
    .sns-share-buttons a.koresuki-share-button .icon-koresuki {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .csm-bilog-id-bar {
      margin: 18px 0 24px;
      padding: 14px 18px;
      background: #0a0a0a;
      color: #ffffff;
      border: 1px solid #262626;
      border-radius: 20px 4px 20px 4px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
      line-height: 1.5;
      box-sizing: border-box;
    }
    .csm-bilog-id-bar * {
      box-sizing: border-box;
    }
    .csm-bilog-id-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .csm-bilog-id-avatar {
      width: 34px;
      height: 34px;
      border-radius: 10px 3px 10px 3px;
      overflow: hidden;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 14px;
      color: #0a0a0a;
      background: #00b8d9;
    }
    .csm-bilog-id-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .csm-bilog-id-meta {
      min-width: 0;
    }
    .csm-bilog-id-title {
      font-weight: 700;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 240px;
    }
    .csm-bilog-id-sub {
      font-size: 11px;
      color: #a3a3a3;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 280px;
    }
    .csm-bilog-id-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-left: auto;
    }
    .csm-bilog-id-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: 12px 3px 12px 3px;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid transparent;
      white-space: nowrap;
      transition: background-color 0.15s ease, opacity 0.15s ease;
    }
    .csm-bilog-id-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .csm-bilog-id-btn-primary {
      background: #ffffff;
      color: #0a0a0a !important;
    }
    .csm-bilog-id-btn-primary:hover {
      background: #e5e5e5;
    }
    .csm-bilog-id-btn-ghost {
      background: #171717;
      color: #e5e5e5 !important;
      border-color: #404040;
    }
    .csm-bilog-id-btn-ghost:hover {
      background: #262626;
      color: #ffffff !important;
    }
    .csm-bilog-id-msg {
      width: 100%;
      font-size: 12px;
      color: #7dd3fc;
      padding-top: 2px;
    }
    .csm-bilog-id-msg.is-error {
      color: #fca5a5;
    }
    .csm-bilog-logo-chip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
      border-radius: 10px 3px 10px 3px;
      padding: 0 8px;
      height: 28px;
      overflow: hidden;
      flex-shrink: 0;
      text-decoration: none;
    }
    .csm-bilog-logo-chip img {
      height: 28px;
      width: auto;
      display: block;
      object-fit: contain;
    }
    .csm-bilog-logo-chip-sm {
      height: 22px;
      padding: 0 6px;
      border-radius: 8px 2px 8px 2px;
    }
    .csm-bilog-logo-chip-sm img {
      height: 22px;
    }
    .csm-bilog-logo-fallback {
      font-weight: 900;
      font-size: 12px;
      color: #0a0a0a;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .csm-bilog-id-title-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .csm-bilog-id-btn-logo {
      background: #ffffff;
      border-color: #ffffff;
      padding: 0 10px;
      height: 32px;
    }
    .csm-bilog-id-btn-logo:hover {
      background: #e5e5e5;
    }
    .csm-bilog-id-btn-logo img {
      height: 28px;
      width: auto;
      display: block;
      object-fit: contain;
    }
    .csm-bilog-home-banner {
      position: relative;
      overflow: hidden;
      margin: 0 0 24px;
      padding: 20px 22px;
      background: #0a0a0a;
      color: #ffffff;
      border: 1px solid #262626;
      border-radius: 26px 4px 26px 4px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      box-sizing: border-box;
      box-shadow: 0 10px 24px -12px rgba(0, 0, 0, 0.45);
    }
    .csm-bilog-home-banner * {
      box-sizing: border-box;
    }
    .csm-bilog-home-leaf {
      position: absolute;
      right: -36px;
      bottom: -44px;
      width: 170px;
      height: auto;
      opacity: 0.14;
      pointer-events: none;
      user-select: none;
    }
    .csm-bilog-home-left {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
      flex: 1 1 260px;
    }
    .csm-bilog-home-copy {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .csm-bilog-home-heading {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      font-weight: 700;
      color: #ffffff;
      line-height: 1.35;
    }
    .csm-bilog-home-desc {
      font-size: 12px;
      color: #d4d4d4;
      line-height: 1.5;
    }
    .csm-bilog-home-actions {
      position: relative;
      z-index: 1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .csm-bilog-home-banner .csm-bilog-id-msg {
      position: relative;
      z-index: 1;
    }
    .csm-bilog-home-count {
      color: #7dd3fc;
      font-weight: 700;
    }
  `;
  document.head.appendChild(style);
}

function createLogoImage(src, alt, fallbackText) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => {
    const span = document.createElement('span');
    span.className = 'csm-bilog-logo-fallback';
    span.textContent = fallbackText;
    img.replaceWith(span);
  });
  return img;
}

function createLogoChip(src, alt, fallbackText, small = false) {
  const chip = document.createElement('span');
  chip.className = small ? 'csm-bilog-logo-chip csm-bilog-logo-chip-sm' : 'csm-bilog-logo-chip';
  chip.appendChild(createLogoImage(src, alt, fallbackText));
  return chip;
}

function createHubLogoLink() {
  const hubLink = document.createElement('a');
  hubLink.href = HUB_URL;
  hubLink.target = '_blank';
  hubLink.rel = 'noopener noreferrer';
  hubLink.className = 'csm-bilog-id-btn csm-bilog-id-btn-logo';
  hubLink.setAttribute('aria-label', 'CSM-Hubを開く');
  hubLink.appendChild(createLogoImage(CSM_HUB_LOGO_URL, 'CSM-Hub', 'CSM-Hub'));
  return hubLink;
}

function buildAvatarElement(name, photoURL, colorKey) {
  const wrap = document.createElement('div');
  wrap.className = 'csm-bilog-id-avatar';
  const safePhoto = String(photoURL ?? '').trim();
  if (safePhoto && PHOTO_URL_PATTERN.test(safePhoto)) {
    const img = document.createElement('img');
    img.src = safePhoto;
    img.alt = name || 'CSM-ID';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      wrap.textContent = (name || 'C').slice(0, 1).toUpperCase();
      wrap.style.background = AVATAR_COLOR_MAP[colorKey] ?? '#00b8d9';
    });
    wrap.appendChild(img);
  } else {
    wrap.textContent = (name || 'C').slice(0, 1).toUpperCase();
    wrap.style.background = AVATAR_COLOR_MAP[colorKey] ?? '#00b8d9';
  }
  return wrap;
}

async function initWidget() {
  const post = normalizePost(window.__CSM_BILOG_POST__);
  const isHome = Boolean(
    window.__CSM_BILOG_HOME__ || document.getElementById('csm-bilog-home-banner')
  );
  if (!post && !isHome) return;

  injectDefaultStyles();

  let firebaseConfig;
  try {
    const res = await fetch(CONFIG_URL, { mode: 'cors' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    firebaseConfig = await res.json();
  } catch (err) {
    console.warn('CSM-Hub Widget: Failed to load config.', err);
    return;
  }

  if (!firebaseConfig?.apiKey || !firebaseConfig?.projectId || !firebaseConfig?.firestoreDatabaseId) {
    return;
  }

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  const state = {
    authReady: false,
    user: null,
    profile: null,
    saved: false,
    bookmarkCount: null,
    busy: false,
    message: '',
    isError: false,
  };

  function renderAll() {
    if (post) {
      renderShareButtons();
      renderIdBar();
    }
    if (isHome) {
      renderHomeBanner();
    }
  }

  function setStatusMessage(msg, isError = false) {
    state.message = msg;
    state.isError = isError;
    renderAll();
  }

  function ensureShareButtons() {
    const containers = document.querySelectorAll('.sns-share-buttons.sns-buttons');
    containers.forEach((box) => {
      let btn = box.querySelector('.koresuki-share-button');
      if (!btn) {
        btn = document.createElement('a');
        btn.setAttribute('role', 'button');
        btn.setAttribute('tabindex', '0');
        btn.className = 'sns-button share-button koresuki-share-button';
        btn.innerHTML =
          '<span class="icon-koresuki social-icon" aria-hidden="true"></span>' +
          '<span class="button-caption">これすき</span>' +
          '<span class="share-count"></span>';
        box.appendChild(btn);
      } else if (!btn.dataset.csmBound) {
        // Upgrade any old link-only snippet button cleanly into an in-page toggle.
        btn.removeAttribute('href');
        btn.removeAttribute('target');
        btn.setAttribute('role', 'button');
        btn.setAttribute('tabindex', '0');
      }

      if (!btn.dataset.csmBound) {
        btn.dataset.csmBound = '1';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          void handleToggleBookmark();
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            void handleToggleBookmark();
          }
        });
      }
    });
  }

  function renderShareButtons() {
    ensureShareButtons();
    const buttons = document.querySelectorAll('.sns-share-buttons a.koresuki-share-button');
    buttons.forEach((btn) => {
      btn.classList.toggle('is-saved', state.saved);
      btn.classList.toggle('is-busy', state.busy);
      btn.setAttribute('aria-pressed', state.saved ? 'true' : 'false');
      btn.setAttribute(
        'aria-label',
        state.saved ? 'これすきを解除' : 'これすきに保存（CSM-ID連携）'
      );
      const iconEl = btn.querySelector('.icon-koresuki');
      if (iconEl) {
        iconEl.innerHTML = state.saved ? HEART_SVG_FILLED : HEART_SVG_OUTLINE;
      }
      const captionEl = btn.querySelector('.button-caption');
      if (captionEl) {
        captionEl.textContent = state.saved ? '保存済み' : 'これすき';
      }
    });
  }

  function getOrCreateIdBar() {
    let bar = document.getElementById('csm-bilog-id-bar');
    if (bar) return bar;

    bar = document.createElement('div');
    bar.id = 'csm-bilog-id-bar';
    bar.className = 'csm-bilog-id-bar';

    const shareBlocks = document.querySelectorAll('.sns-share');
    if (shareBlocks.length > 0) {
      const target = shareBlocks[shareBlocks.length - 1];
      target.insertAdjacentElement('afterend', bar);
    } else {
      const entryContent = document.querySelector('.entry-content');
      if (entryContent) {
        entryContent.insertAdjacentElement('afterend', bar);
      } else {
        document.body.appendChild(bar);
      }
    }
    return bar;
  }

  function renderIdBar() {
    const bar = getOrCreateIdBar();
    bar.textContent = '';

    const left = document.createElement('div');
    left.className = 'csm-bilog-id-left';

    const meta = document.createElement('div');
    meta.className = 'csm-bilog-id-meta';

    const titleEl = document.createElement('div');
    titleEl.className = 'csm-bilog-id-title';

    const subEl = document.createElement('div');
    subEl.className = 'csm-bilog-id-sub';

    const actions = document.createElement('div');
    actions.className = 'csm-bilog-id-actions';

    if (!state.authReady) {
      const titleRow = document.createElement('div');
      titleRow.className = 'csm-bilog-id-title-row';
      titleRow.appendChild(createLogoChip(CSM_ID_LOGO_URL, 'CSM-ID', 'CSM-ID', true));
      subEl.textContent = '接続中...';
      left.appendChild(buildAvatarElement('C', '', 'cyan'));
      meta.append(titleRow, subEl);
      left.appendChild(meta);
      bar.appendChild(left);
      return;
    }

    if (!state.user) {
      const titleRow = document.createElement('div');
      titleRow.className = 'csm-bilog-id-title-row';
      titleRow.appendChild(createLogoChip(CSM_ID_LOGO_URL, 'CSM-ID', 'CSM-ID', true));
      titleEl.textContent = '連携';
      titleRow.appendChild(titleEl);
      subEl.textContent = 'ログインすると「これすき」がCSM-Hubと同期されます';
      left.appendChild(buildAvatarElement('C', '', 'cyan'));
      meta.append(titleRow, subEl);
      left.appendChild(meta);

      const loginBtn = document.createElement('button');
      loginBtn.type = 'button';
      loginBtn.className = 'csm-bilog-id-btn csm-bilog-id-btn-primary';
      loginBtn.disabled = state.busy;
      loginBtn.textContent = 'Googleでログイン';
      loginBtn.addEventListener('click', () => void handleSignIn(false));

      actions.append(loginBtn, createHubLogoLink());
    } else {
      const displayName =
        state.profile?.displayName || state.user.displayName || 'CSM-ID メンバー';
      const photoURL = state.profile?.photoURL || state.user.photoURL || '';
      const colorKey = state.profile?.avatarColor || 'cyan';
      const titleRow = document.createElement('div');
      titleRow.className = 'csm-bilog-id-title-row';
      titleEl.textContent = displayName;
      titleRow.append(
        titleEl,
        createLogoChip(CSM_ID_LOGO_URL, 'CSM-ID', 'CSM-ID', true)
      );
      subEl.textContent = state.profile?.csmIdCode
        ? `${state.profile.csmIdCode} · ${state.saved ? 'この記事は保存済み' : '連携中'}`
        : state.saved
          ? 'この記事は保存済み · CSM-Hubでパス作成できます'
          : '連携中 · CSM-Hubでパス作成できます';
      left.appendChild(buildAvatarElement(displayName, photoURL, colorKey));
      meta.append(titleRow, subEl);
      left.appendChild(meta);

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = state.saved
        ? 'csm-bilog-id-btn csm-bilog-id-btn-primary'
        : 'csm-bilog-id-btn csm-bilog-id-btn-ghost';
      saveBtn.disabled = state.busy;
      saveBtn.textContent = state.saved ? '♥ 保存済み' : '♡ これすき';
      saveBtn.addEventListener('click', () => void handleToggleBookmark());

      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'csm-bilog-id-btn csm-bilog-id-btn-ghost';
      logoutBtn.disabled = state.busy;
      logoutBtn.textContent = 'ログアウト';
      logoutBtn.addEventListener('click', () => void handleSignOut());

      actions.append(saveBtn, createHubLogoLink(), logoutBtn);
    }

    bar.append(left, actions);

    if (state.message) {
      const msgEl = document.createElement('div');
      msgEl.className = `csm-bilog-id-msg${state.isError ? ' is-error' : ''}`;
      msgEl.textContent = state.message;
      bar.appendChild(msgEl);
    }
  }

  function getOrCreateHomeBanner() {
    let banner = document.getElementById('csm-bilog-home-banner');
    if (banner) {
      banner.className = 'csm-bilog-home-banner';
      return banner;
    }

    banner = document.createElement('div');
    banner.id = 'csm-bilog-home-banner';
    banner.className = 'csm-bilog-home-banner';

    const mainEl = document.querySelector('#main, main.main, main');
    if (mainEl) {
      mainEl.insertAdjacentElement('afterbegin', banner);
    } else {
      document.body.insertAdjacentElement('afterbegin', banner);
    }
    return banner;
  }

  function renderHomeBanner() {
    const banner = getOrCreateHomeBanner();
    banner.textContent = '';

    const leaf = document.createElement('img');
    leaf.src = LEAF_SHAPE_URL;
    leaf.alt = '';
    leaf.setAttribute('aria-hidden', 'true');
    leaf.referrerPolicy = 'no-referrer';
    leaf.className = 'csm-bilog-home-leaf';
    banner.appendChild(leaf);

    const left = document.createElement('div');
    left.className = 'csm-bilog-home-left';

    const copy = document.createElement('div');
    copy.className = 'csm-bilog-home-copy';

    const heading = document.createElement('div');
    heading.className = 'csm-bilog-home-heading';

    const desc = document.createElement('div');
    desc.className = 'csm-bilog-home-desc';

    const actions = document.createElement('div');
    actions.className = 'csm-bilog-home-actions';

    if (!state.authReady) {
      heading.appendChild(createLogoChip(CSM_ID_LOGO_URL, 'CSM-ID', 'CSM-ID', false));
      desc.textContent = '接続中...';
      copy.append(heading, desc);
      left.appendChild(copy);
      banner.appendChild(left);
      return;
    }

    if (!state.user) {
      const lead = document.createElement('span');
      lead.textContent = 'で「これすき」を保存・同期';
      heading.append(createLogoChip(CSM_ID_LOGO_URL, 'CSM-ID', 'CSM-ID', false), lead);
      desc.textContent =
        'Googleアカウントでそのままログイン／新規登録できます。気に入った記事をCSM-Hubでも見返せます。';
      copy.append(heading, desc);
      left.appendChild(copy);

      const loginBtn = document.createElement('button');
      loginBtn.type = 'button';
      loginBtn.className = 'csm-bilog-id-btn csm-bilog-id-btn-primary';
      loginBtn.disabled = state.busy;
      loginBtn.textContent = 'Googleでログイン / 新規登録';
      loginBtn.addEventListener('click', () => void handleSignIn(false));

      actions.append(loginBtn, createHubLogoLink());
    } else {
      const displayName =
        state.profile?.displayName || state.user.displayName || 'CSM-ID メンバー';
      const photoURL = state.profile?.photoURL || state.user.photoURL || '';
      const colorKey = state.profile?.avatarColor || 'cyan';

      left.appendChild(buildAvatarElement(displayName, photoURL, colorKey));

      const nameSpan = document.createElement('span');
      nameSpan.textContent = displayName;
      heading.append(nameSpan, createLogoChip(CSM_ID_LOGO_URL, 'CSM-ID', 'CSM-ID', true));

      const parts = [];
      if (state.profile?.csmIdCode) {
        parts.push(state.profile.csmIdCode);
      } else {
        parts.push('CSM-Hubでパス発行できます');
      }
      desc.textContent = parts.join(' · ');
      if (typeof state.bookmarkCount === 'number') {
        const sep = document.createTextNode(' · ');
        const countSpan = document.createElement('span');
        countSpan.className = 'csm-bilog-home-count';
        countSpan.textContent = `これすき ${state.bookmarkCount}件保存中`;
        desc.append(sep, countSpan);
      }

      copy.append(heading, desc);
      left.appendChild(copy);

      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'csm-bilog-id-btn csm-bilog-id-btn-ghost';
      logoutBtn.disabled = state.busy;
      logoutBtn.textContent = 'ログアウト';
      logoutBtn.addEventListener('click', () => void handleSignOut());

      actions.append(createHubLogoLink(), logoutBtn);
    }

    banner.append(left, actions);

    if (state.message) {
      const msgEl = document.createElement('div');
      msgEl.className = `csm-bilog-id-msg${state.isError ? ' is-error' : ''}`;
      msgEl.textContent = state.message;
      banner.appendChild(msgEl);
    }
  }

  async function loadUserState(user) {
    if (!user) {
      state.profile = null;
      state.saved = false;
      state.bookmarkCount = null;
      renderAll();
      return;
    }

    const profilePath = `csmProfiles/${user.uid}`;
    const tasks = [
      getDoc(doc(db, 'csmProfiles', user.uid)).catch((err) => {
        logFirestoreError(err, 'get', profilePath, user);
        return null;
      }),
      post
        ? getDoc(doc(db, 'csmBookmarks', user.uid, 'articles', post.articleId)).catch((err) => {
            logFirestoreError(err, 'get', `csmBookmarks/${user.uid}/articles/${post.articleId}`, user);
            return null;
          })
        : Promise.resolve(null),
      isHome
        ? getDocs(
            query(
              collection(db, 'csmBookmarks', user.uid, 'articles'),
              where('uid', '==', user.uid),
              limit(100)
            )
          ).catch((err) => {
            logFirestoreError(err, 'list', `csmBookmarks/${user.uid}/articles`, user);
            return null;
          })
        : Promise.resolve(null),
    ];

    const [profileSnap, bookmarkSnap, listSnap] = await Promise.all(tasks);

    if (auth.currentUser?.uid !== user.uid) return;
    state.profile = profileSnap && profileSnap.exists() ? profileSnap.data() : null;
    state.saved = Boolean(bookmarkSnap && bookmarkSnap.exists());
    state.bookmarkCount = listSnap ? listSnap.size : null;
    renderAll();
  }

  async function handleSignIn(saveAfterLogin) {
    if (state.busy) return;
    state.busy = true;
    state.message = '';
    renderAll();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      state.user = cred.user;
      await loadUserState(cred.user);
      if (post && saveAfterLogin && !state.saved) {
        await saveBookmark(cred.user);
      } else if (post && saveAfterLogin && state.saved) {
        setStatusMessage('この記事はすでに「これすき」に保存済みです。');
      } else {
        setStatusMessage('CSM-IDでログインしました。');
      }
    } catch (err) {
      setStatusMessage(formatFriendlyAuthError(err), true);
    } finally {
      state.busy = false;
      renderAll();
    }
  }

  async function handleSignOut() {
    if (state.busy) return;
    state.busy = true;
    renderAll();
    try {
      await signOut(auth);
      state.user = null;
      state.profile = null;
      state.saved = false;
      state.bookmarkCount = null;
      setStatusMessage('ログアウトしました。');
    } catch {
      setStatusMessage('ログアウトに失敗しました。', true);
    } finally {
      state.busy = false;
      renderAll();
    }
  }

  async function saveBookmark(user) {
    if (!post) return;
    if (!user.emailVerified) {
      setStatusMessage('メールアドレス確認済みのGoogleアカウントでログインしてください。', true);
      return;
    }
    const path = `csmBookmarks/${user.uid}/articles/${post.articleId}`;
    try {
      await setDoc(doc(db, 'csmBookmarks', user.uid, 'articles', post.articleId), {
        uid: user.uid,
        articleId: post.articleId,
        title: post.title,
        link: post.link,
        excerpt: post.excerpt,
        date: post.date,
        category: post.category,
        thumbnailUrl: post.thumbnailUrl,
        createdAt: serverTimestamp(),
      });
      state.saved = true;
      setStatusMessage('「これすき」に保存しました。CSM-Hubでも見返せます。');
    } catch (err) {
      logFirestoreError(err, 'create', path, user);
      setStatusMessage('保存できませんでした。通信状態やログイン状態をご確認ください。', true);
    }
  }

  async function removeBookmark(user) {
    if (!post) return;
    if (!user.emailVerified) {
      setStatusMessage('メールアドレス確認済みのGoogleアカウントでログインしてください。', true);
      return;
    }
    const path = `csmBookmarks/${user.uid}/articles/${post.articleId}`;
    try {
      await deleteDoc(doc(db, 'csmBookmarks', user.uid, 'articles', post.articleId));
      state.saved = false;
      setStatusMessage('「これすき」から解除しました。');
    } catch (err) {
      logFirestoreError(err, 'delete', path, user);
      setStatusMessage('解除できませんでした。時間をおいてお試しください。', true);
    }
  }

  async function handleToggleBookmark() {
    if (!post || state.busy) return;
    if (!state.user) {
      await handleSignIn(true);
      return;
    }
    state.busy = true;
    state.message = '';
    renderAll();
    try {
      if (state.saved) {
        await removeBookmark(state.user);
      } else {
        await saveBookmark(state.user);
      }
    } finally {
      state.busy = false;
      renderAll();
    }
  }

  renderAll();

  onAuthStateChanged(auth, (nextUser) => {
    state.user = nextUser;
    state.authReady = true;
    void loadUserState(nextUser);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void initWidget();
  });
} else {
  void initWidget();
}
