import { toast } from './utils.js';

export function isNativeApp() {
  try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  catch (_) { return false; }
}

function capPlugin(name) {
  try { return window.Capacitor?.Plugins?.[name] || null; } catch (_) { return null; }
}

/* ---------- 0. Durable login session (survives WebView storage loss) ---------- */
// Supabase keeps the login in localStorage. Android can drop WebView storage (cache cleanup, process kill, OS restore),
// which forces a fresh login. Inside the APK we mirror the session into SharedPreferences (@capacitor/preferences)
// and restore it when localStorage is empty. Web/PWA and older APKs without the plugin behave exactly as before.
const AUTH_MIRROR_PREFIX = 'sbauth:';
const mirrored = {};

// IndexedDB helper (SQLite-backed on Android WebView/Chrome — survives process kill & battery saver)
function idbOp(mode, fn) {
  return new Promise(resolve => {
    try {
      const req = indexedDB.open('tuitly_auth_store', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
      };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction('kv', mode);
          const store = tx.objectStore('kv');
          const op = fn(store);
          if (op && typeof op.onsuccess !== 'undefined') {
            op.onsuccess = () => resolve(op.result ?? null);
            op.onerror = () => resolve(null);
          } else {
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(null);
          }
        } catch (_) { resolve(null); }
      };
    } catch (_) { resolve(null); }
  });
}
const idbGet = k => idbOp('readonly', s => s.get(k));
const idbSet = (k, v) => idbOp('readwrite', s => s.put(v, k));
const idbDel = k => idbOp('readwrite', s => s.delete(k));

export const durableAuthStorage = {
  async getItem(key) {
    let v = null;
    try { v = localStorage.getItem(key); } catch (_) {}
    const P = isNativeApp() ? capPlugin('Preferences') : null;
    if (v) {
      if (mirrored[key] !== v) {
        mirrored[key] = v;
        idbSet(key, v);
        if (P) { try { await P.set({ key: AUTH_MIRROR_PREFIX + key, value: v }); } catch (_) {} }
      }
      return v;
    }
    if (P) {
      try {
        const r = await P.get({ key: AUTH_MIRROR_PREFIX + key });
        if (r?.value) {
          try { localStorage.setItem(key, r.value); } catch (_) {}
          idbSet(key, r.value);
          mirrored[key] = r.value;
          return r.value;
        }
      } catch (_) {}
    }
    const idbVal = await idbGet(key);
    if (typeof idbVal === 'string' && idbVal) {
      try { localStorage.setItem(key, idbVal); } catch (_) {}
      if (P) { try { await P.set({ key: AUTH_MIRROR_PREFIX + key, value: idbVal }); } catch (_) {} }
      mirrored[key] = idbVal;
      return idbVal;
    }
    return null;
  },
  async setItem(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
    mirrored[key] = value;
    await idbSet(key, value);
    const P = isNativeApp() ? capPlugin('Preferences') : null;
    if (P) { try { await P.set({ key: AUTH_MIRROR_PREFIX + key, value }); } catch (_) {} }
  },
  async removeItem(key) {
    try { localStorage.removeItem(key); } catch (_) {}
    delete mirrored[key];
    await idbDel(key);
    const P = isNativeApp() ? capPlugin('Preferences') : null;
    if (P) { try { await P.remove({ key: AUTH_MIRROR_PREFIX + key }); } catch (_) {} }
  }
};

/* ---------- 1. Haptic Feedback ---------- */
export function nativeHaptic(kind = 'light', enabled = true) {
  if (!enabled || !isNativeApp()) return;
  const H = capPlugin('Haptics');
  if (!H) return;
  try {
    if (kind === 'success') H.notification({ type: 'SUCCESS' });
    else if (kind === 'warn') H.notification({ type: 'WARNING' });
    else if (kind === 'medium') H.impact({ style: 'MEDIUM' });
    else H.impact({ style: 'LIGHT' });
  } catch (_) {}
}

/* ---------- 2. Android Status Bar Sync (Light / Dark) ---------- */
export function syncNativeStatusBar(isDark, enabled = true) {
  if (!enabled || !isNativeApp()) return;
  const SB = capPlugin('StatusBar');
  if (!SB) return;
  try {
    SB.setStyle({ style: isDark ? 'DARK' : 'LIGHT' });
    SB.setBackgroundColor({ color: isDark ? '#0B1215' : '#1B4332' });
  } catch (_) {}
}

/* ---------- 3. Smart Hardware Back Button ---------- */
let backWired = false;
let lastBackTs = 0;
export function initNativeBackButton({ getView, go, isEnabled }) {
  if (backWired || !isNativeApp()) return;
  const App = capPlugin('App');
  if (!App?.addListener) return;
  backWired = true;
  try {
    App.addListener('backButton', () => {
      if (!isEnabled()) return;
      const openOverlay = document.querySelector('.chat-lightbox, .modal, .chat-head-pop');
      if (openOverlay) { openOverlay.remove(); return; }
      const v = getView();
      if (v && v.n && v.n !== 'home') { go('home'); return; }
      const now = Date.now();
      if (now - lastBackTs < 2000) {
        App.exitApp();
      } else {
        lastBackTs = now;
        toast('Press back again to exit Tuitly');
      }
    });
  } catch (_) {}
}

/* ---------- 4. Native Android Share Sheet ---------- */
export async function nativeShare({ title, text, url }, enabled = true) {
  const Share = enabled && isNativeApp() ? capPlugin('Share') : null;
  if (Share?.share) {
    try {
      await Share.share({ title: title || 'Tuitly', text: text || '', url: url || '' });
      return true;
    } catch (_) { return false; }
  }
  if (navigator.share) {
    try { await navigator.share({ title: title || 'Tuitly', text: text || '', url: url || '' }); return true; }
    catch (_) {}
  }
  const full = [text, url].filter(Boolean).join('\n');
  if (navigator.clipboard?.writeText && full) {
    await navigator.clipboard.writeText(full);
    toast('Copied to clipboard!', 'ok');
    return true;
  }
  return false;
}

/* ---------- 5. Offline Local Class Alarm Reminders (15 min before class) ---------- */
export async function scheduleTodayClassAlarms(sessions = [], enabled = true) {
  if (!enabled || !isNativeApp() || !Array.isArray(sessions) || !sessions.length) return;
  const LN = capPlugin('LocalNotifications');
  if (!LN?.schedule) return;
  try {
    const perm = await LN.checkPermissions();
    if (perm?.display !== 'granted') {
      const req = await LN.requestPermissions();
      if (req?.display !== 'granted') return;
    }
    const now = Date.now();
    const toSchedule = [];
    for (const s of sessions) {
      if (!s.session_date || !s.start_time || s.status === 'cancelled' || s.status === 'held') continue;
      const dt = new Date(`${s.session_date}T${s.start_time}`);
      const fireAt = dt.getTime() - 15 * 60 * 1000;
      if (isNaN(fireAt) || fireAt <= now + 30000) continue;
      const numericId = Math.abs(String(s.id).split('').reduce((a, c) => ((a << 5) - a) + c.charCodeAt(0), 0)) % 2000000000;
      toSchedule.push({
        id: numericId || Math.floor(Math.random() * 999999),
        title: `⏰ Class in 15 mins: ${s.batches?.name || 'Tuition'}`,
        body: `${s.subjects?.name_en ? s.subjects.name_en + ' · ' : ''}Starts at ${s.start_time.slice(0, 5)}`,
        schedule: { at: new Date(fireAt), allowWhileIdle: true },
        channelId: 'tuitly_chat_bubbles'
      });
    }
    if (toSchedule.length) await LN.schedule({ notifications: toSchedule });
  } catch (_) {}
}

/* ---------- 6. FCM Push Registration (Native Android) ---------- */
let fcmWired = false;
let lastFcmToken = null;

// Call right before sign-out so a logged-out phone stops receiving that user's notifications.
export async function unregisterNativeFcm(sb) {
  if (!lastFcmToken) return;
  try { await sb.from('fcm_tokens').delete().eq('token', lastFcmToken); } catch (_) {}
}
export async function initNativeFcm(sb, me, onNavigate) {
  if (fcmWired || !isNativeApp() || !me) return;
  const Push = capPlugin('PushNotifications');
  if (!Push) return;
  fcmWired = true;
  try {
    let perm = await Push.checkPermissions();
    if (perm.receive === 'prompt') perm = await Push.requestPermissions();
    if (perm.receive !== 'granted') return;
    await Push.register();
    Push.addListener('registration', async token => {
      if (!token?.value) return;
      lastFcmToken = token.value;
      try {
        // RPC re-assigns the token to the CURRENT user (shared phone / account switch safe).
        const r = await sb.rpc('register_fcm_token', { p_token: token.value, p_platform: 'android' });
        if (r.error) {
          // Fallback for databases that have not run Tuitly_V28_FCM_and_Flags_Sync.sql yet
          await sb.from('fcm_tokens').upsert({
            user_id: me.id,
            token: token.value,
            platform: 'android',
            updated_at: new Date().toISOString()
          }, { onConflict: 'token' });
        }
      } catch (_) {}
    });
    Push.addListener('pushNotificationActionPerformed', action => {
      const data = action?.notification?.data || {};
      if (onNavigate) onNavigate(data);
    });
  } catch (_) {}
}

/* ---------- 6b. Share login token with native Lock-Screen Direct Reply ---------- */
// Needs @capacitor/preferences in the APK (already in package.json). Older APKs without it: safe no-op.
export async function syncNativeAuth(session) {
  if (!isNativeApp()) return;
  const P = capPlugin('Preferences');
  if (!P) return;
  try {
    if (session?.access_token) {
      await P.set({ key: 'tuitly_access_token', value: session.access_token });
      await P.set({ key: 'tuitly_access_exp', value: String(session.expires_at || 0) });
    } else {
      await P.remove({ key: 'tuitly_access_token' });
      await P.remove({ key: 'tuitly_access_exp' });
    }
  } catch (_) {}
}

/* ---------- 7. Biometric (Fingerprint / Face) App Lock ---------- */
const BIO_KEY = 'tuitly_bio_lock_v1';
export function isBiometricEnabled() {
  try { return localStorage.getItem(BIO_KEY) === '1'; } catch (_) { return false; }
}
export function toggleBiometricPref() {
  const next = !isBiometricEnabled();
  try { localStorage.setItem(BIO_KEY, next ? '1' : '0'); } catch (_) {}
  toast(next ? '🔐 Fingerprint App Lock ON' : '🔓 Fingerprint App Lock OFF', 'ok');
  return next;
}

let bioUnlocked = false;
export async function maybeEnforceBiometricLock(adminFlagOn) {
  if (bioUnlocked || !adminFlagOn || !isNativeApp() || !isBiometricEnabled()) return true;
  const Bio = capPlugin('NativeBiometric');
  if (!Bio?.verifyIdentity) return true;
  try {
    const avail = await Bio.isAvailable();
    if (!avail?.isAvailable) return true;
    await Bio.verifyIdentity({
      reason: 'Unlock Tuitly Workspace',
      title: 'Tuitly Biometric Lock',
      subtitle: 'Verify fingerprint or face to open',
      negativeButtonText: 'Cancel'
    });
    bioUnlocked = true;
    return true;
  } catch (_) {
    // Show retry lock overlay instead of exposing data
    document.querySelector('.bio-lock-screen')?.remove();
    const el = document.createElement('div');
    el.className = 'bio-lock-screen';
    el.innerHTML = `<div class="bio-card">
      <div style="font-size:44px;margin-bottom:8px">🔐</div>
      <h2 style="margin:0 0 6px">Tuitly Locked</h2>
      <p class="muted" style="font-size:13px;margin:0 0 16px">Use your fingerprint or face to unlock your workspace.</p>
      <button type="button" class="btn full" id="bioRetryBtn">🔓 Unlock Now</button>
    </div>`;
    document.body.appendChild(el);
    el.querySelector('#bioRetryBtn').onclick = async () => {
      const ok = await maybeEnforceBiometricLock(true);
      if (ok) el.remove();
    };
    return false;
  }
}

export function renderBiometricProfileCard(adminFlagOn) {
  if (!adminFlagOn) return '';
  const on = isBiometricEnabled();
  const nativeNote = isNativeApp()
    ? 'Protects your Fee Ledger & Workspace with phone Fingerprint / Face Unlock.'
    : 'Ready for your Native Android APK (takes effect automatically inside the installed Android app).';
  return `<div class="card" style="background:var(--bg);margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
      <div>
        <b style="font-size:13.5px">🔐 Fingerprint / Biometric App Lock</b>
        <div class="muted" style="font-size:12px;margin-top:2px">${nativeNote}</div>
      </div>
      <button type="button" class="btn sm ${on ? '' : 'ghost'}" onclick="onToggleBiometric()">${on ? 'ON ✓' : 'OFF'}</button>
    </div>
  </div>`;
}

/* ---------- 8. Deep Links / Android App Links (WhatsApp -> Native App) ---------- */
let urlOpenWired = false;
export function initNativeAppLinks(onDeepLink) {
  if (urlOpenWired || !isNativeApp()) return;
  const App = capPlugin('App');
  if (!App?.addListener) return;
  urlOpenWired = true;
  try {
    App.addListener('appUrlOpen', ({ url }) => {
      if (!url) return;
      try {
        const u = new URL(url);
        if (onDeepLink) onDeepLink(u.searchParams, url);
      } catch (_) {}
    });
  } catch (_) {}
}

/* ---------- 9. In-App Native APK Auto-Update Banner ---------- */
function cmpVer(a, b) {
  const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

export async function checkNativeApkUpdate(flags, enabled = true) {
  if (!enabled || !isNativeApp()) return;
  const latestVer = flags?._latest_apk_version;
  const apkUrl = flags?._latest_apk_url;
  if (!latestVer || !apkUrl) return;
  if (!/^\d+(\.\d+){0,3}$/.test(String(latestVer)) || !/^https:\/\/[^\s"'<>]+$/i.test(String(apkUrl))) return;
  const App = capPlugin('App');
  if (!App?.getInfo) return;
  try {
    const info = await App.getInfo();
    if (cmpVer(latestVer, info?.version || '0.0.0') > 0) {
      if (document.querySelector('.apk-upd-bar')) return;
      const bar = document.createElement('div');
      bar.className = 'apk-upd-bar';
      bar.innerHTML = `
        <div><b>🚀 Tuitly v${latestVer} Available</b><div class="muted" style="font-size:11.5px">New native update ready to install</div></div>
        <div style="display:flex;gap:6px;align-items:center">
          <a class="btn sm" href="${apkUrl}" target="_blank" rel="noopener">Update Now</a>
          <button type="button" class="link" style="padding:0 4px" onclick="this.closest('.apk-upd-bar').remove()">✕</button>
        </div>`;
      document.body.prepend(bar);
    }
  } catch (_) {}
}
