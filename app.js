import './js/bn.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { $, esc, jsq, iso, today, addDays, hm, hmRange, fmtDate, taka, tag, avatarHtml, DAYS, NONE, wa, val, toast, ask, emptyState, skeletonView, errorState } from './js/utils.js';
import { DOW, WEEK_ORDER, STATUS_META, addDaysIso, dowOf, weekStartIso, weekDates, monthKey, monthBounds, shiftMonth, monthLabel, weeklyRoutine, classesPerWeek, isOverdue, summarize, describeSession, monthReportText } from './js/schedule-utils.js';
import { BD_DIVISIONS, BD_AREAS, parseLoc, buildLocPicker, onDivChange, onDistChange, onAreaChange, readLocPicker, detectGPS } from './js/bd-locations.js';
import { DEFAULT_FLAGS, isFlag, applyTheme, toggleTheme, themeIcon, renderTodayHero, openHolidayModal, openFeeReceipt, examsTabView, createExamModal, enterMarksModal, openProgressReport, openGuardianLinkModal, renderGuardianPortal, renderTeacherVerifyCard, uploadTeacherVerifyDoc, openVerifyDoc, renderAdminFeatureFlags } from './js/v18-features.js';
import { t, getLang, toggleLang, initPwaInstall, renderPwaInstallBar, triggerPwaInstall, dismissPwaInstall, maybeShowOnboarding, initPullToRefresh, renderQuickFab, toggleFab } from './js/i18n.js';
import { openVisitingCardModal, homeworkTabView, addHomeworkModal, reviewHomeworkModal, syllabusTabView, openQuickAttendanceModal, renderIncomeChart, downloadCsv, exportFullBackup, renderReferralCard } from './js/v19-features.js';
import { compressImage, checkRoutineClash, checkDateClash, openBroadcastModal, openAttendanceRegisterModal, renderStudentHwAndExams, submitHomeworkModal } from './js/v20-pro.js';
import { isSoundMuted, showHeadsUpBanner, openProNotifCenter, navigateFromNotif } from './js/notifications.js';
import { markRoomSeen, linkifyEscaped, copyChatText, scrollToMsg, openImageLightbox, TEACHER_QUICK_REPLIES, renderProChatInbox } from './js/chat-pro.js';
import { calcProfileCompletion, renderProfileProgress, renderFeeProgressBar, renderFeeLedgerList, buildDueSummaryText, greetingLine, renderScheduleGrouped } from './js/ui-pro.js';
import { pushChatHead, setChatHeadVisibility, clearChatHeadForRoom } from './js/chat-head.js';
import { isNativeApp, nativeHaptic, syncNativeStatusBar, initNativeBackButton, nativeShare, scheduleTodayClassAlarms, initNativeFcm, syncNativeAuth, durableAuthStorage, unregisterNativeFcm, maybeEnforceBiometricLock, toggleBiometricPref, renderBiometricProfileCard, initNativeAppLinks, checkNativeApkUpdate } from './js/native-bridge.js';

const $app = document.getElementById('app');

if (!SUPABASE_URL || SUPABASE_URL.includes('PASTE')) {
  $app.innerHTML = `<div class="login-wrap"><div class="login"><img src="icon-192.png" width="76" height="76" alt="Tuitly" style="border-radius:16px"><h1>Tuitly</h1><p class="muted">Open <code>config.js</code> and paste your Supabase <b>Project URL</b> and <b>Anon Key</b> to go live.</p></div></div>`;
  throw new Error('config.js not set');
}

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: durableAuthStorage, persistSession: true, autoRefreshToken: true } });
const q = async p => { const { data, error } = await p; if (error) { toast(error.message, 'bad'); throw error; } return data; };

let me, prof, tp, sp, mode, appFlags = { ...DEFAULT_FLAGS }, freeBatchLimit = 999, view = { n: 'home' }, tab = 'members', bFilter = 'active', batchQ = '', schedFilter = 'all', feeFilter = 'all', feeLedgerTab = 'open', feeLedgerBatch = 'all', feeLedgerQ = '', feeLedgerCache = null, feeMonth = today().slice(0, 7), feeScope = 'month', stuClassMonth = today().slice(0, 7), schedSummaryMonth = today().slice(0, 7), feeSumFilter = 'all', lastFeeReport = '', lastSchedSumReport = '', isChatPopup = false, subLvl = 'all', exDiv = '', exDist = '', exArea = '', exLvl = 'all', exQ = '', ch = null, allSubs = [], unreadCount = 0, nbSelectedSubs = [], nbSubQ = '', nbSubLvl = 'all', chatTab = 'all', chatQ = '', chatInboxFilter = 'all', chatInboxQ = '', chatInboxCache = null, typingTimerMap = {}, lastTypingSent = 0, replyTarget = null, roomCacheMsgs = [], tpSelectedSubs = [], tpSubQ = '', exTab = 'teachers', exStuCls = '', exStuGrp = '', nbLinkedStudents = [];

/* ---------- auth & roles ---------- */
let nativeOAuthWired = false;
function wireNativeOAuthCallback() {
  if (nativeOAuthWired || !isNativeApp()) return;
  nativeOAuthWired = true;
  initNativeAppLinks(async (params, fullUrl) => {
    if (fullUrl && fullUrl.startsWith('app.tuitly.bd://auth-callback')) {
      try {
        const hashPart = fullUrl.includes('#') ? fullUrl.split('#')[1] : '';
        const hp = new URLSearchParams(hashPart);
        const at = hp.get('access_token'), rt = hp.get('refresh_token');
        const code = params.get('code');
        if (at && rt) {
          await sb.auth.setSession({ access_token: at, refresh_token: rt });
          toast('Signed in with Google!', 'ok');
          return boot();
        }
        if (code) {
          await sb.auth.exchangeCodeForSession(code);
          toast('Signed in with Google!', 'ok');
          return boot();
        }
      } catch (e) {
        toast('Google login error: ' + (e?.message || e), 'bad');
      }
      return;
    }
    const tId = params.get('teacher'), op = params.get('open'), oid = params.get('id'), gt = params.get('guardian');
    if (gt) { renderGuardianPortal($app, sb, gt); return; }
    if (!me) return;
    if (tId) { go('teacherProfile', { id: tId }); return; }
    if (op === 'chat' && oid) { go('chat', { room: oid }); return; }
    if (op === 'batch' && oid) { go(mode === 'teacher' ? 'batch' : 'home', mode === 'teacher' ? { id: oid } : {}); return; }
    if (op === 'fees') { go(mode === 'teacher' ? 'fees' : 'home'); return; }
    if (op === 'schedule') { go(mode === 'teacher' ? 'schedule' : 'home'); return; }
  });
}

async function boot() {
  applyTheme(true);
  wireNativeOAuthCallback();
  const gTok = new URLSearchParams(location.search).get('guardian');
  if (gTok) return await renderGuardianPortal($app, sb, gTok);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { me = null; return loginView(); }
  me = session.user;
  prof = await q(sb.from('profiles').select('*').eq('id', me.id).single());
  [tp, sp] = await Promise.all([
    q(sb.from('teacher_profiles').select('user_id').eq('user_id', me.id).maybeSingle()),
    q(sb.from('student_profiles').select('user_id').eq('user_id', me.id).maybeSingle())
  ]);
  if (!tp && !sp) return roleView();
  try { mode = localStorage.mode; } catch (e) {}
  if ((mode === 'teacher' && !tp) || (mode === 'student' && !sp) || !mode) mode = tp ? 'teacher' : 'student';
  const refParam = new URLSearchParams(location.search).get('ref');
  if (refParam) { try { localStorage.setItem('tuitly_ref', refParam); } catch (_) {} }
  await refreshMeta();
  if (flagOn('referral_system')) {
    let savedRef = '';
    try { savedRef = localStorage.getItem('tuitly_ref') || ''; } catch (_) {}
    if (savedRef && !prof.referred_by) {
      sb.rpc('claim_referral', { p_code: savedRef }).then(r => { if (r.data) try { localStorage.removeItem('tuitly_ref'); } catch (_) {} });
    }
  }
  if (flagOn('quick_fab_refresh')) initPullToRefresh(() => draw());
  if (flagOn('onboarding_pwa')) setTimeout(() => maybeShowOnboarding(true), 450);
  startNotifStream();
  syncNativeStatusBar(document.documentElement.dataset.theme === 'dark', flagOn('native_haptics'));
  initNativeBackButton({ getView: () => view, go, isEnabled: () => flagOn('native_back_nav') });
  initNativeFcm(sb, me, data => navigateFromNotif({ type: data?.type, ref_id: data?.ref_id }, go, mode));
  sb.auth.getSession().then(r => syncNativeAuth(r?.data?.session)).catch(() => {});
  await maybeEnforceBiometricLock(flagOn('native_biometric_lock'));
  checkNativeApkUpdate(appFlags, flagOn('native_apk_updater'));
  initNativeAppLinks(params => {
    const tId = params.get('teacher'), op = params.get('open'), oid = params.get('id'), gt = params.get('guardian');
    if (gt) { renderGuardianPortal($app, sb, gt); return; }
    if (tId) { go('teacherProfile', { id: tId }); return; }
    if (op === 'chat' && oid) { go('chat', { room: oid }); return; }
    if (op === 'batch' && oid) { go(mode === 'teacher' ? 'batch' : 'home', mode === 'teacher' ? { id: oid } : {}); return; }
    if (op === 'fees') { go(mode === 'teacher' ? 'fees' : 'home'); return; }
    if (op === 'schedule') { go(mode === 'teacher' ? 'schedule' : 'home'); return; }
  });
  const spParams = new URLSearchParams(location.search);
  const urlTid = spParams.get('teacher');
  const openType = spParams.get('open');
  const openId = spParams.get('id');
  isChatPopup = (spParams.get('popup') === '1') || (openType === 'chat' && !!openId && !window.Capacitor && /Android/i.test(navigator.userAgent) && window.innerHeight < 760);
  if (isChatPopup) document.body.classList.add('chat-popup-mode');
  if (urlTid) {
    go('teacherProfile', { id: urlTid });
  } else if (openType === 'chat' && openId) {
    if (!isChatPopup) { try { history.replaceState({}, '', location.pathname); } catch (_) {} }
    go('chat', { room: openId });
  } else if (openType === 'batch' && openId) {
    try { history.replaceState({}, '', location.pathname); } catch (_) {}
    go(mode === 'teacher' ? 'batch' : 'home', mode === 'teacher' ? { id: openId } : {});
  } else if (openType === 'fees') {
    try { history.replaceState({}, '', location.pathname); } catch (_) {}
    go(mode === 'teacher' ? 'fees' : 'home');
  } else if (openType === 'schedule') {
    try { history.replaceState({}, '', location.pathname); } catch (_) {}
    go(mode === 'teacher' ? 'schedule' : 'home');
  } else {
    go('home');
  }
}

let authTab = 'signin';
function loginView(msg = '', isOk = false) {
  const isUp = authTab === 'signup';
  const gIcon = `<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  $app.innerHTML = `<div class="auth-shell"><div class="auth-card">
    <div class="auth-hero">
      <div class="auth-hero-brand"><img src="icon-192.png" alt="Tuitly"><div><b>TUITLY</b><span>Smart Tuition Platform · BD</span></div></div>
      <div>
        <h1>Manage Batches, Fees &amp; Students Effortlessly</h1>
        <p>Built for private tutors, coaching batches, and students across Bangladesh (Class 6–10 &amp; HSC).</p>
        <div class="auth-feats">
          <div class="auth-feat">${svg('calendar')} <span>Routine, 12-Class Cycle &amp; Missed/Makeup Tracker</span></div>
          <div class="auth-feat">${svg('wallet')} <span>Fee Ledger, Partial Payments &amp; WhatsApp Reminders</span></div>
          <div class="auth-feat">${svg('chat')} <span>Batch Chat with PDF, Word, Photo &amp; Voice Notes</span></div>
        </div>
      </div>
      <div style="font-size:11.5px;color:#A7F3D0">100% Free · Secure Private Storage · Web &amp; Android</div>
    </div>
    <div class="auth-form-col">
      <button type="button" class="chip auth-lang" id="authLang">${getLang() === 'bn' ? 'English' : 'বাংলা'}</button>
      <div class="auth-tabs">
        <button type="button" class="${!isUp ? 'on' : ''}" id="tabSi">Sign In</button>
        <button type="button" class="${isUp ? 'on' : ''}" id="tabSu">Create Account</button>
      </div>
      <h2 style="font-size:20px;margin-bottom:4px">${isUp ? 'Create your Tuitly account' : 'Welcome back'}</h2>
      <p class="muted" style="margin:0 0 16px">${isUp ? 'Join as a Teacher or Student in seconds.' : 'Sign in to access your batches, classes, and chat.'}</p>

      <button type="button" class="btn-google" id="g">${gIcon}<span>Continue with Google</span></button>
      <div class="or" style="text-align:center">or continue with email</div>

      ${isUp ? `<label>Full Name</label><input id="fn" type="text" placeholder="e.g., Tanvir Ahmed" autocomplete="name">` : ''}
      <label>Email Address</label>
      <input id="em" type="email" placeholder="you@gmail.com" autocomplete="email">
      <label>Password</label>
      <div class="pw-wrap">
        <input id="pw" type="password" placeholder="Min 6 characters" autocomplete="${isUp ? 'new-password' : 'current-password'}">
        <button type="button" class="pw-eye" id="pwToggle">Show</button>
      </div>
      <button type="button" class="btn full" id="authSubmit" style="padding:12px;font-size:14.5px;margin-top:4px">${isUp ? 'Create Account' : 'Sign In'}</button>
      <div class="auth-msg ${msg ? (isOk ? 'ok' : 'err') : ''}">${esc(msg)}</div>
    </div>
  </div></div>`;

  $('#authLang').onclick = () => { toggleLang(); loginView(); };
  $('#tabSi').onclick = () => { authTab = 'signin'; loginView(); };
  $('#tabSu').onclick = () => { authTab = 'signup'; loginView(); };
  $('#pwToggle').onclick = () => {
    const el = $('#pw');
    const show = el.type === 'password';
    el.type = show ? 'text' : 'password';
    $('#pwToggle').textContent = show ? 'Hide' : 'Show';
  };
  $('#g').onclick = async () => {
    if (isNativeApp()) {
      const { data, error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: 'app.tuitly.bd://auth-callback', skipBrowserRedirect: true }
      });
      if (error) return loginView(error.message);
      if (data?.url) window.open(data.url, '_system');
      return;
    }
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  };
  $('#authSubmit').onclick = async () => {
    const email = val('em'), password = document.getElementById('pw').value;
    if (!email || password.length < 6) return loginView('Enter a valid email and at least 6-character password.');
    const btn = $('#authSubmit'); btn.disabled = true; btn.textContent = isUp ? 'Creating account...' : 'Signing in...';
    if (isUp) {
      const name = val('fn');
      const { data, error } = await sb.auth.signUp({ email, password, options: name ? { data: { full_name: name } } : undefined });
      if (error) loginView(error.message);
      else if (!data.session) loginView('Account created! Check your email to confirm, then Sign In.', true);
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) loginView(error.message);
    }
  };
}

function roleView() {
  $app.innerHTML = `<div class="login-wrap"><div class="login">
    <img src="icon-192.png" width="72" height="72" alt="Tuitly" style="border-radius:16px">
    <h1>Welcome to Tuitly</h1>
    <p class="muted" style="margin-bottom:16px">How will you use Tuitly? (You can enable both later)</p>
    <button class="btn big" onclick="chooseRole('teacher')">I Teach (Teacher)</button>
    <button class="btn big gold" onclick="chooseRole('student')">I Study (Student)</button>
  </div></div>`;
}

async function chooseRole(r, both) {
  await q(sb.from('profiles').update({ roles: both ? ['teacher', 'student'] : [r] }).eq('id', me.id));
  await q(sb.from(r === 'teacher' ? 'teacher_profiles' : 'student_profiles').insert({ user_id: me.id }));
  try { localStorage.mode = r; } catch (e) {}
  window.addEventListener('online', () => {
  const b = document.getElementById('netBanner'); if (b) b.style.display = 'none';
  toast('Back online', 'ok');
});
window.addEventListener('offline', () => {
  const b = document.getElementById('netBanner'); if (b) b.style.display = 'block';
  toast('You are offline', 'bad');
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const modals = document.querySelectorAll('.modal');
    if (modals.length) modals[modals.length - 1].remove();
  }
});
initPwaInstall();
boot();
}
function switchMode() { mode = mode === 'teacher' ? 'student' : 'teacher'; try { localStorage.mode = mode; } catch (e) {} go('home'); }
async function signOut() { try { localStorage.removeItem('mode'); } catch (e) {} try { await unregisterNativeFcm(sb); } catch (e) {} sb.auth.signOut(); }
async function refreshMeta() {
  const [subs, ns, psRes] = await Promise.all([
    q(sb.from('subjects').select('*').order('level').order('sort_order')),
    q(sb.from('notifications').select('id').eq('is_read', false)),
    sb.from('platform_settings').select('feature_flags,free_batch_limit').eq('id', 1).maybeSingle()
  ]);
  allSubs = subs || [];
  unreadCount = (ns || []).length;
  appFlags = { ...DEFAULT_FLAGS, ...(psRes?.data?.feature_flags || {}) };
  freeBatchLimit = psRes?.data?.free_batch_limit || 999;
  applyTheme(isFlag(appFlags, 'dark_mode'));
}
const flagOn = k => isFlag(appFlags, k);
const subName = id => (allSubs.find(s => s.id === id) || {}).name_en || '';

/* ---------- Realtime Notifications + Sound + Mobile Lock-Screen Web Push ---------- */
const VAPID_PUBLIC_KEY = 'BMXog-4shSGekXCEM0P787BeZtWxX9T_0xn7Co_gDfWr4e9U2SY-Jk4HBzfqLZuQ0Uoiskz1kIatnWQpBSoE1Z8';
let notifCh = null;

function urlB64ToUint8(b64) {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

function updateBellBadge(cnt) {
  unreadCount = Math.max(0, cnt || 0);
  document.querySelectorAll('[data-notif-bell]').forEach(btn => {
    let dot = btn.querySelector('.bell-dot');
    if (unreadCount > 0) {
      if (!dot) { dot = document.createElement('span'); dot.className = 'bell-dot'; btn.appendChild(dot); }
      dot.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
    } else if (dot) {
      dot.remove();
    }
  });
}

function playNotifChime() {
  if (isSoundMuted()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx(), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.26);
  } catch (e) {}
}

function startNotifStream() {
  if (!me) return;
  if (notifCh) sb.removeChannel(notifCh);
  notifCh = sb.channel('notif-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + me.id }, async payload => {
      const n = payload.new;
      updateBellBadge(unreadCount + 1);
      playNotifChime();
      const allowQuick = flagOn('chat_heads_quick_reply');
      const quickReplyFn = allowQuick ? async (roomId, txt) => {
        const { error } = await sb.from('messages').insert({ room_id: roomId, body: txt });
        if (error) { toast(error.message, 'bad'); throw error; }
        toast('Reply sent!', 'ok');
      } : null;
      showHeadsUpBanner(n, item => navigateFromNotif(item, go, mode), quickReplyFn);
      if (allowQuick && n.type === 'chat' && n.ref_id && !(view.n === 'chat' && String(view.room) === String(n.ref_id))) {
        pushChatHead({ roomId: n.ref_id, title: n.title || 'New Message', preview: n.body || '', sb, q, me, onOpenFull: rid => go('chat', { room: rid }) });
      }
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try {
          const tag = (n.type || 'tuitly') + '-' + (n.ref_id || 'gen');
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) reg.showNotification(n.title || 'Tuitly', { body: n.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag, renotify: true });
          else new Notification(n.title || 'Tuitly', { body: n.body || '', icon: 'icon-192.png', tag });
        } catch (e) {}
      }
    })
    .subscribe();
}

async function enableMobilePush() {
  if (isNativeApp()) {
    const Push = window.Capacitor?.Plugins?.PushNotifications;
    if (!Push) return toast('Native push plugin not found in this APK', 'bad');
    try {
      const perm = await Push.requestPermissions();
      if (perm?.receive !== 'granted') return toast('Allow Notifications in Phone Settings -> Apps -> Tuitly', 'bad');
      await initNativeFcm(sb, me, data => navigateFromNotif({ type: data?.type, ref_id: data?.ref_id }, go, mode));
      await Push.register();
      toast('🔔 Native Android Push Enabled!', 'ok');
      draw();
    } catch (err) {
      toast('Native push setup: ' + (err?.message || err), 'bad');
    }
    return;
  }
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return toast('Push notifications are not supported in this browser', 'bad');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return toast('Notification permission denied', 'bad');
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.pushManager) {
      toast('Browser notifications enabled!', 'ok');
      return;
    }
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8(VAPID_PUBLIC_KEY)
      });
    }
    const j = sub.toJSON();
    await q(sb.from('push_subscriptions').upsert({
      user_id: me.id,
      endpoint: j.endpoint,
      keys: j.keys
    }, { onConflict: 'endpoint' }));
    toast('🔔 Mobile Push Notifications Enabled!', 'ok');
    draw();
  } catch (err) {
    toast('Push setup: ' + (err.message || 'Check HTTPS/PWA mode'), 'bad');
  }
}

async function openNotifs() {
  await openProNotifCenter({
    sb, q, me, mode, go,
    onReadChange: cnt => updateBellBadge(cnt),
    onEnablePush: enableMobilePush
  });
}

/* ---------- shell, toast & modal ---------- */
const ICON = {
  batches: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="M16 8l-2 6-6 2 2-6z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  shield: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;
const navItems = () => [
  ...(mode === 'teacher'
    ? [['home', 'Tuitions & Batches', 'batches'], ['schedule', 'Schedule', 'calendar'], ['fees', 'Fee Ledger', 'wallet'], ['explore', 'Find People', 'compass'], ['chat', 'Chat & Notes', 'chat']]
    : [['home', 'My Classes', 'home'], ['explore', 'Find Teachers', 'compass'], ['chat', 'Chat & Notes', 'chat']]),
  ...(prof?.is_developer ? [['admin', 'Admin Panel', 'shield']] : []),
  ['profile', 'Profile', 'profile']
];

function shell(html) {
  if (isChatPopup) {
    $app.innerHTML = `<div class="chat-popup-shell"><main class="view-in">${html}</main></div>`;
    return;
  }
  const act = navItems().some(i => i[0] === view.n) ? view.n : 'home';
  const nav = navItems().map(([k, l, i]) => `<button class="nav ${k === act ? 'on' : ''}" onclick="go('${k}')">${svg(i)}<span>${esc(t(l))}</span></button>`).join('');
  const mobNav = navItems().slice(0, 5).map(([k, l, i]) => `<button class="nav ${k === act ? 'on' : ''}" onclick="go('${k}')">${svg(i)}<span>${esc(t(l).split(' ')[0])}</span></button>`).join('');
  const sw = tp && sp ? `<button class="chip" onclick="switchMode()">${mode === 'teacher' ? 'Teacher' : 'Student'} ⇄</button>` : '';
  const langBtn = flagOn('bn_en_toggle') ? `<button class="chip" onclick="onToggleLang()" title="Switch Bangla / English">${getLang() === 'bn' ? 'EN' : 'বাংলা'}</button>` : '';
  const dmBtn = flagOn('dark_mode') ? `<button class="bell-btn" onclick="onToggleTheme()" title="Toggle Dark / Light Mode" aria-label="Toggle Dark Mode" style="font-size:16px">${themeIcon()}</button>` : '';
  const adminTopBtn = prof?.is_developer ? `<button class="bell-btn ${view.n === 'admin' ? 'on' : ''}" onclick="go('admin')" title="Admin Panel" aria-label="Admin Panel">${svg('shield')}</button>` : '';
  const profTopBtn = `<button class="prof-top-btn ${view.n === 'profile' ? 'on' : ''}" onclick="go('profile')" title="Profile" aria-label="Profile">${avatarHtml(prof?.photo_url, prof?.name, 'sm')}</button>`;
  $app.innerHTML = `<div class="app">
    <aside class="side">
      <div class="brand"><img src="icon-192.png" width="38" height="38" alt="Tuitly" style="border-radius:10px"><div style="flex:1"><b>TUITLY</b><span>${mode === 'teacher' ? 'Teacher Workspace' : 'Student Portal'}</span></div>${dmBtn}<button class="bell-btn" data-notif-bell onclick="openNotifs()" title="Notifications" aria-label="Notifications">${svg('bell')}${unreadCount ? `<span class="bell-dot">${unreadCount > 99 ? '99+' : unreadCount}</span>` : ''}</button></div>
      ${nav}
      <div class="who"><div style="display:flex;align-items:center;gap:9px;margin-bottom:4px;cursor:pointer" onclick="go('profile')" title="Open Profile">${avatarHtml(prof?.photo_url, prof?.name, 'sm')}<div style="min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(prof?.name || 'User')}</b><span class="muted">${mode === 'teacher' ? 'Teacher' : 'Student'}</span></div></div>${sw}</div>
    </aside>
    <div class="mw">
      <header class="top"><img src="icon-192.png" width="30" height="30" alt="Tuitly" style="border-radius:8px;cursor:pointer" onclick="go('home')"><b style="cursor:pointer" onclick="go('home')">TUITLY</b><span class="grow"></span>${langBtn}${sw}${dmBtn}${adminTopBtn}<button class="bell-btn" data-notif-bell onclick="openNotifs()" title="Notifications" aria-label="Notifications">${svg('bell')}${unreadCount ? `<span class="bell-dot">${unreadCount > 99 ? '99+' : unreadCount}</span>` : ''}</button>${profTopBtn}</header>
      <div id="netBanner" class="net-banner" style="display:${navigator.onLine ? 'none' : 'block'}">📡 You are offline — showing cached data</div>
      ${renderPwaInstallBar(flagOn('onboarding_pwa'))}
      <main class="view-in">${html}</main>
    </div>
    ${renderQuickFab(flagOn('quick_fab_refresh') && !['batch', 'chat', 'teacherProfile'].includes(view.n) && !(mode === 'teacher' && view.n === 'home') && !['chat', 'newBatch', 'profile', 'admin'].includes(view.n), mode === 'teacher', flagOn('holiday_calendar'))}
    <nav class="bottom">${mobNav}</nav>
  </div>`;
}

function go(n, p = {}) {
  setChatHeadVisibility(n === 'chat');
  if (n === 'chat' && p?.room) clearChatHeadForRoom(p.room); view = { n, ...p }; if (n !== 'chat' && ch) { sb.removeChannel(ch); ch = null; } if (n === 'batch') tab = p.tab || 'members'; draw(); window.scrollTo(0, 0); }
function setTab(t) { tab = t; draw(); }
function setBFilter(f) { bFilter = f; draw(); }

let drawSeq = 0;
async function draw() {
  const seq = ++drawSeq;
  const mainEl = document.querySelector('main');
  let skelTimer = null;
  if (mainEl && view.n !== 'newBatch') {
    skelTimer = setTimeout(() => { if (seq === drawSeq && mainEl.isConnected) mainEl.innerHTML = skeletonView(); }, 180);
  }
  try {
    if (view.n === 'profile') { await profileView(); return; }
    const R = { schedule: scheduleView, fees: feesView, explore: exploreView, chat: chatView, admin: adminView, teacherProfile: teacherProfileView };
    if (R[view.n]) { await R[view.n](); return; }
    if (view.n === 'newBatch') { newBatchView(); return; }
    if (view.n === 'batch') { await batchView(); return; }
    if (mode === 'teacher') await teacherHome(); else await studentHome();
  } catch (e) {
    console.error(e);
    if (seq === drawSeq) shell(errorState(e?.message || 'Network error while loading data.'));
  } finally {
    if (skelTimer) clearTimeout(skelTimer);
  }
}
function retryDraw() { draw(); }

/* ---------- teacher dashboard ---------- */
let monthSummary = '';
const payLine = () => { const n = localStorage.getItem('tuitly_pay_no'); return n ? ' bKash/Nagad: ' + n : ''; };
window.shareMonthSummary = () => window.open('https://wa.me/?text=' + encodeURIComponent(monthSummary), '_blank');
window.setPayNumber = () => {
  const box = document.querySelector('.due-head');
  box.innerHTML = '<input id="payNo" inputmode="numeric" placeholder="01XXXXXXXXX"><button class="btn sm" id="paySave">OK</button>';
  box.querySelector('#paySave').onclick = () => { localStorage.setItem('tuitly_pay_no', box.querySelector('#payNo').value.trim()); draw(); };
};
async function teacherHome() {
  const [bs, rq, fs, ms, cs, tdCls, allSc] = await Promise.all([
    q(sb.from('batches').select('*').eq('teacher_id', me.id).order('created_at', { ascending: false })),
    q(sb.from('enroll_requests').select('*,batches(name,default_fee),profiles!student_id(name)').eq('teacher_id', me.id).in('status', ['pending', 'contacted']).order('created_at')),
    q(sb.from('fees').select('*,batch_members(display_name,phone)').eq('teacher_id', me.id)),
    q(sb.from('batch_members').select('id,batch_id,status,member_type,student_id,display_name,invite_code').eq('status', 'active')),
    q(sb.from('class_sessions').select('batch_id,status,session_date').eq('teacher_id', me.id).eq('status', 'held')),
    flagOn('today_dashboard') ? q(sb.from('class_sessions').select('*,batches(name),subjects(name_en)').eq('teacher_id', me.id).eq('session_date', today()).order('start_time')) : Promise.resolve([]),
    q(sb.from('schedules').select('batch_id,days_of_week,start_time,end_time').eq('teacher_id', me.id).eq('is_active', true))
  ]);

  const activeB = bs.filter(b => b.status !== 'archived');
  const archivedB = bs.filter(b => b.status === 'archived');
  const bqLow = batchQ.trim().toLowerCase();
  const list = (bFilter === 'active' ? activeB : archivedB).filter(b => !bqLow || (b.name || '').toLowerCase().includes(bqLow) || (b.location || '').toLowerCase().includes(bqLow) || (b.subject_ids || []).some(sid => (subName(sid) || '').toLowerCase().includes(bqLow)));
  const gLine = greetingLine(prof?.name);
  scheduleTodayClassAlarms(tdCls, flagOn('native_local_alarms'));

  const totalStudents = activeB.reduce((sum, b) => sum + (b.member_mode === 'count_only' ? (b.member_count || 0) : ms.filter(m => m.batch_id === b.id).length), 0);
  const collected = fs.reduce((a, f) => a + (+f.amount_paid || 0), 0);
  const due = fs.reduce((a, f) => a + Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0)), 0);

  const L = (en, bn) => getLang() === 'bn' ? bn : en;
  const rem = f => Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0));
  const dues = fs.filter(f => f.status !== 'paid' && rem(f) > 0).sort((x, y) => rem(y) - rem(x));
  const pay = localStorage.getItem('tuitly_pay_no') || '';
  const dueRows = dues.slice(0, 5).map(f => {
    const nm = f.batch_members?.display_name || bs.find(b => b.id === f.batch_id)?.name || L('Student', 'স্টুডেন্ট');
    const link = wa(f.batch_members?.phone, `Assalamu Alaikum, ${nm}-er ${f.billing_period || ''} tuition fee ${taka(rem(f))} baki ache.${pay ? ' bKash/Nagad: ' + pay : ''} - ${prof?.name || 'Teacher'}`);
    return `<div class="due-row"><div><b>${esc(nm)}</b><div class="muted">${esc(f.billing_period || '')}</div></div><b class="due-amt">${taka(rem(f))}</b>${link ? `<a class="btn sm wa" href="${link}" target="_blank" rel="noopener">${L('Remind', 'মনে করান')}</a>` : `<button class="btn sm ghost" onclick="go('fees')">${L('Open', 'দেখুন')}</button>`}</div>`;
  }).join('');
  const month = today().slice(0, 7);
  monthSummary = `${L('Tuition summary', 'টিউশন সামারি')} (${month})\n${L('Classes held this month', 'এই মাসে ক্লাস হয়েছে')}: ${cs.filter(c => String(c.session_date).startsWith(month)).length}\n${L('Active students', 'মোট স্টুডেন্ট')}: ${totalStudents}\n${L('Total collected', 'মোট আদায়')}: ${taka(collected)}\n${L('Total due', 'মোট বাকি')}: ${taka(due)}`;
  const act = (icon, label, fn) => `<button class="qa" onclick="${fn}">${svg(icon)}<span>${label}</span></button>`;
  const steps = [[bs.length, L('Create a batch', 'ব্যাচ বানান'), "go('newBatch')"], [totalStudents, L('Add students', 'স্টুডেন্ট যোগ করুন'), activeB[0] ? `go('batch',{id:'${activeB[0].id}'})` : "go('newBatch')"], [allSc?.length, L('Set a schedule', 'শিডিউল দিন'), activeB[0] ? `openBatchSchedule('${activeB[0].id}')` : "go('newBatch')"]];

  shell(`
    <div class="page-head">
      <div><div class="page-sub">${esc(gLine.dateStr)}</div><h2>${esc(gLine.greet)}</h2></div>
      <button class="btn" onclick="go('newBatch')">+ ${L('New Batch', 'নতুন ব্যাচ')}</button>
    </div>
    ${steps.some(x => !x[0]) ? `<div class="card steps"><b>${L('Finish setting up', 'সেটআপ শেষ করুন')}</b>${steps.map(([ok, l, fn]) => `<button class="step ${ok ? 'done' : ''}" onclick="${fn}"><i>${ok ? '✓' : ''}</i>${l}</button>`).join('')}</div>` : ''}
    ${flagOn('today_dashboard') ? renderTodayHero(tdCls, true) : ''}
    <div class="money">
      <button onclick="go('fees')"><span>${L('Due', 'বাকি')}</span><strong>${taka(due)}</strong></button>
      <button onclick="go('fees')"><span>${L('Collected', 'আদায়')}</span><strong>${taka(collected)}</strong></button>
    </div>
    <div class="page-sub counts">${activeB.length} ${L('batches', 'ব্যাচ')} · ${totalStudents} ${L('students', 'স্টুডেন্ট')}</div>
    <div class="qa-row">
      ${flagOn('visiting_card') ? act('profile', L('Card', 'কার্ড'), `onOpenVisitingCard('${me.id}')`) : ''}
      ${act('compass', L('Share', 'শেয়ার'), `shareTeacherProfile('${me.id}')`)}
      ${flagOn('holiday_calendar') ? act('calendar', L('Holiday', 'ছুটি'), 'onOpenHoliday()') : ''}
      ${flagOn('broadcast_notice') ? act('bell', L('Notice', 'নোটিশ'), 'onOpenBroadcast()') : ''}
      ${act('batches', L('Followers', 'ফলোয়ার'), `viewFollowers('${me.id}')`)}
      ${act('wallet', L('Summary', 'সামারি'), 'shareMonthSummary()')}
    </div>
    ${dues.length ? `<div class="card"><div class="due-head"><b>${L('Fees to collect', 'যাদের ফি বাকি')} (${dues.length})</b><button class="link" onclick="setPayNumber()">${pay ? 'bKash: ' + esc(pay) : L('Add bKash number', 'bKash নম্বর দিন')}</button></div>${dueRows}${dues.length > 5 ? `<button class="link" onclick="go('fees')">${L('See all', 'সব দেখুন')}</button>` : ''}</div>` : ''}

    ${rq.length ? `<div class="banner">
      <div><b>${rq.length} Pending Join Request(s)</b><div class="muted">${rq.map(r => `${r.request_type === 'demo' ? '[DEMO] ' : ''}${esc(r.profiles?.name)} → ${esc(r.batches?.name)}`).join(' · ')}</div></div>
      <div class="badges">${rq.map(r => `
        <button class="btn sm ghost" onclick="contactReq('${r.id}','${r.student_id}')">Chat ${esc(r.profiles?.name?.split(' ')[0])}</button>
        <button class="btn sm" onclick="acceptReq('${r.id}',${+r.batches?.default_fee || 0})">Accept</button>
        <button class="btn sm danger" onclick="declineReq('${r.id}')">Decline</button>
      `).join('')}</div>
    </div>` : ''}

    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      <div class="tabs" style="margin:0">
        <button class="${bFilter === 'active' ? 'on' : ''}" onclick="setBFilter('active')">Active (${activeB.length})</button>
        <button class="${bFilter === 'archived' ? 'on' : ''}" onclick="setBFilter('archived')">Archived (${archivedB.length})</button>
      </div>
      <input id="batchSearchInp" value="${esc(batchQ)}" placeholder="Search batch, subject, area..." oninput="setBatchQ(this.value)" style="margin:0;max-width:230px;padding:6px 11px;font-size:13px">
    </div>

    <div class="grid2">
      ${list.map(b => {
        const bMs = ms.filter(m => m.batch_id === b.id);
        const offlineMs = b.member_mode === 'count_only' ? [] : bMs.filter(m => !m.student_id);
        const cnt = b.member_mode === 'count_only' ? (b.member_count || 0) : bMs.length;
        const held = cs.filter(c => c.batch_id === b.id).length;
        const pct = b.fee_type === 'cycle_12' ? Math.min(100, Math.round(((held % (b.classes_per_cycle || 12)) / (b.classes_per_cycle || 12)) * 100)) : 0;
        return `<div class="bcard">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div class="badges"><span class="muted">${esc([b.type, b.level, b.visibility].filter(Boolean).join(' · '))}</span> ${offlineMs.length ? tag(offlineMs.length === 1 && b.type === 'single' ? 'Offline Student' : offlineMs.length + ' Offline', 'warn') : ''} ${b.status === 'archived' ? tag('archived') : ''}</div>
              <div style="text-align:right"><b>${taka(b.default_fee)}</b><div class="muted" style="font-size:11px">${b.fee_type === 'cycle_12' ? (b.classes_per_cycle || 12) + '-Class Cycle' : b.fee_type}</div></div>
            </div>
            <h3 style="margin:10px 0 4px;font-size:16px">${esc(b.name)}</h3>
            ${(b.subject_ids || []).length ? `<div class="sub-chips">${b.subject_ids.map(sid => `<span class="sub-chip">${esc(subName(sid) || 'Subject')}</span>`).join('')}</div>` : ''}
            <div class="muted" style="margin-top:6px">${cnt}${b.seat_limit ? '/' + b.seat_limit : ''} ${b.member_mode === 'count_only' ? '(Count-Only)' : 'students'} ${b.location ? '· ' + esc(b.location) : ''}</div>
            ${(() => {
              const bsc = (allSc || []).filter(x => x.batch_id === b.id);
              if (!bsc.length) return `<div class="muted" style="font-size:12px;margin-top:4px;color:var(--gold)">📅 No class schedule set yet</div>`;
              const dNames = [...new Set(bsc.flatMap(x => x.days_of_week || []))].map(d => DAYS[d]).filter(Boolean);
              const firstT = hmRange(bsc[0].start_time, bsc[0].end_time);
              return `<div class="muted" style="font-size:12px;margin-top:4px;color:var(--g);font-weight:600">📅 ${esc(dNames.join(', '))} · ${esc(firstT)}</div>`;
            })()}
            ${b.fee_type === 'cycle_12' ? `<div class="prog-wrap"><div class="prog-meta"><span>12-Class Cycle</span><span>${held % (b.classes_per_cycle || 12)} / ${b.classes_per_cycle || 12} held</span></div><div class="prog-bar"><div class="prog-fill" style="width:${Math.max(6, pct)}%"></div></div></div>` : ''}
          </div>
          <div class="bcard-foot">
            <button class="btn sm" onclick="go('batch',{id:'${b.id}'})">${L('Manage', 'ম্যানেজ')}</button>
            <button class="link" onclick="openBatchSchedule('${b.id}')">${L('Schedule', 'শিডিউল')}</button>
            ${offlineMs.length === 1 ? `<button class="link" style="color:var(--g);font-weight:700" onclick="openLinkOfflineModal('${offlineMs[0].id}',${jsq(offlineMs[0].display_name || b.name)},${jsq(b.name)},'${b.id}',${jsq(offlineMs[0].invite_code || '')})">🔗 Connect / Invite</button>` : ''}
            <button class="link" onclick="openBatchChat('${b.id}')">${L('Chat', 'চ্যাট')}</button>
          </div>
        </div>`;
      }).join('') || emptyState('📚', bFilter === 'archived' ? 'No archived batches' : 'No active tuitions yet', bFilter === 'archived' ? 'Archived batches and their fee history will appear here.' : 'Create your first single-student tuition or group batch to track schedules, attendance & fees.', bFilter === 'active' ? `<button class="btn sm" onclick="go('newBatch')">+ New Tuition / Batch</button>` : '')}
    </div>
  `);
}

function newBatchView() {
  shell(`<button class="back" onclick="go('home')">← Back to Batches</button>
  <div class="card nb-shell" style="max-width:640px">
    <div style="margin-bottom:16px">
      <h2 style="margin:0">✨ New Tuition / Batch</h2>
      <div class="page-sub">Set up a group batch or 1-to-1 home tuition in under 30 seconds</div>
    </div>

    <div class="nb-step">
      <div class="nb-step-head"><span class="nb-num">1</span><b>Tuition Type &amp; Fee Setup</b></div>
      <input type="hidden" id="ty" value="batch">
      <div class="nb-type-grid">
        <button type="button" class="nb-type-card on" id="nbTypeBatch" onclick="pickNbType('batch')">
          <span style="font-size:22px">👥</span>
          <div><b>Group Batch</b><div class="muted" style="font-size:11.5px">Multiple students · Coaching / Batch</div></div>
        </button>
        <button type="button" class="nb-type-card" id="nbTypeSingle" onclick="pickNbType('single')">
          <span style="font-size:22px">👤</span>
          <div><b>Single Home Tuition</b><div class="muted" style="font-size:11.5px">1-to-1 student · Private tutor</div></div>
        </button>
      </div>
      <label id="nmLbl">Batch or Student Name</label>
      <input id="nm" placeholder="e.g., HSC-26 Physics Batch A">
      <div class="row">
        <div><label>Class Level</label><select id="lv"><option value="6-8">Class 6–8</option><option value="9-10">Class 9–10 (SSC)</option><option value="hsc" selected>HSC (11–12)</option></select></div>
        <div><label>Fee System</label><select id="ft"><option value="monthly">Monthly</option><option value="cycle_12">Every 12 Held Classes</option><option value="per_class">Per Class</option></select></div>
      </div>
      <div class="row">
        <div>
          <label>Default Fee (৳)</label>
          <input id="fe" type="number" inputmode="numeric" placeholder="2000" style="margin-bottom:6px">
          <div class="fee-presets">
            ${[1000, 1500, 2000, 3000, 5000].map(a => `<button type="button" class="qr-chip" onclick="setNbFeePreset(${a})">৳${a.toLocaleString()}</button>`).join('')}
          </div>
        </div>
        <div>
          <label>Visibility</label>
          <select id="vi"><option value="private">Private (Invite Only)</option><option value="public">Public (Open Enroll)</option></select>
          <label style="margin-top:8px">Member Mode</label>
          <select id="mm"><option value="linked_or_named">Linked / Named Members</option><option value="count_only">Count-Only (Just Number)</option></select>
        </div>
      </div>
    </div>

    <div class="nb-step">
      <div class="nb-step-head"><span class="nb-num">2</span><b>Subjects &amp; Location</b></div>
      <div class="sub-picker">
        <div class="loc-head">
          <label style="margin:0">Subjects (Select Multiple · Search English/Bangla)</label>
          <span class="muted" id="nbSubCount">${nbSelectedSubs.length} selected</span>
        </div>
        <div id="nbSelChips" class="sub-sel-chips"></div>
        <div class="row" style="margin-bottom:6px">
          <input id="nbSubSearch" placeholder="Search Physics, Math, গণিত, ICT..." value="${esc(nbSubQ)}" oninput="filterNbSubs(this.value)" style="margin:0">
          <select onchange="setNbSubLvl(this.value)" style="flex:0 0 105px;margin:0">
            <option value="all" ${nbSubLvl === 'all' ? 'selected' : ''}>All</option>
            <option value="6-8" ${nbSubLvl === '6-8' ? 'selected' : ''}>6–8</option>
            <option value="9-10" ${nbSubLvl === '9-10' ? 'selected' : ''}>9–10</option>
            <option value="hsc" ${nbSubLvl === 'hsc' ? 'selected' : ''}>HSC</option>
          </select>
        </div>
        <div id="nbSubList" class="sub-list"></div>
      </div>
      ${buildLocPicker('nb', prof?.area || '', 'Tuition Area (Division → District → Area)')}
      <label>Room / House / Online Link (Optional)</label>
      <input id="lo" placeholder="e.g., Road 4, House 12 or Zoom">
    </div>

    <div class="nb-step">
      <div class="nb-step-head"><span class="nb-num">3</span><b>Weekly Class Schedule (Optional · Kobe Kon Time)</b></div>
      <div class="fee-presets" style="margin-bottom:8px">
        <button type="button" class="qr-chip" onclick="pickRoutinePreset('smw','nbdw')">Sat · Mon · Wed</button>
        <button type="button" class="qr-chip" onclick="pickRoutinePreset('stt','nbdw')">Sun · Tue · Thu</button>
        <button type="button" class="qr-chip" onclick="pickRoutinePreset('daily','nbdw')">Sat–Thu (6 days)</button>
        <button type="button" class="qr-chip" onclick="pickRoutinePreset('clear','nbdw')">Clear</button>
      </div>
      <div class="days">${WEEK_ORDER.map(i => `<label><input type="checkbox" name="nbdw" value="${i}" onchange="renderNbDayTimes()">${DAYS[i]}</label>`).join('')}</div>
      <div id="nbDayTimeRows" style="margin-top:6px"><div class="muted" style="font-size:12px">Tap days above (or a quick preset) to set Start &amp; End time for each day.</div></div>
    </div>

    <div class="nb-step">
      <div class="nb-step-head"><span class="nb-num">4</span><b>Connect Students (Optional)</b></div>
      <div class="sub-picker" style="background:var(--g-soft);border-color:var(--line)">
        <div class="loc-head">
          <label style="margin:0;color:var(--g)">Connect Registered Student(s) Directly</label>
          <span class="muted" id="nbStuCount">${nbLinkedStudents.length} linked</span>
        </div>
        <div id="nbStuChips" class="sub-sel-chips"></div>
        <div class="row" style="margin-bottom:6px">
          <input id="nbStuQ" placeholder="Search registered student by name or email..." style="margin:0" onkeydown="if(event.key==='Enter')searchNbStudents()">
          <button type="button" class="btn sm" style="flex:0 0 auto" onclick="searchNbStudents()">Search</button>
        </div>
        <div id="nbStuRes"></div>
        <div class="muted" style="font-size:11.5px;margin-top:4px">Student registered na thakle khali rekhe create koro — offline student poreo add korte parba.</div>
      </div>
    </div>

    <button class="btn full" style="padding:12px;font-size:15px" onclick="saveBatch()">✓ Create Tuition / Batch</button>
  </div>`);
  renderNbSubs(); renderNbStuChips();
}
function pickNbType(v) {
  const el = document.getElementById('ty');
  if (el) el.value = v;
  document.getElementById('nbTypeBatch')?.classList.toggle('on', v === 'batch');
  document.getElementById('nbTypeSingle')?.classList.toggle('on', v === 'single');
  const nm = document.getElementById('nm');
  if (nm) nm.placeholder = v === 'single' ? 'e.g., Rahim (Class 9 Science)' : 'e.g., HSC-26 Physics Batch A';
}
function setNbFeePreset(amt) {
  const el = document.getElementById('fe');
  if (el) { el.value = amt; el.focus(); }
}
function renderNbSubs() {
  const chipsEl = document.getElementById('nbSelChips');
  const listEl = document.getElementById('nbSubList');
  const cntEl = document.getElementById('nbSubCount');
  if (!chipsEl || !listEl) return;
  if (cntEl) cntEl.textContent = nbSelectedSubs.length + ' selected';
  chipsEl.innerHTML = nbSelectedSubs.map(id => {
    const s = allSubs.find(x => x.id === id);
    return s ? `<span class="sub-sel-chip">${esc(s.name_en)} <button type="button" onclick="toggleNbSub('${id}')">×</button></span>` : '';
  }).join('') || '<span class="muted" style="font-size:12px">Tap subjects below to add multiple subjects.</span>';

  const qStr = nbSubQ.toLowerCase();
  const filtered = allSubs.filter(s => s.is_active
    && (nbSubLvl === 'all' || s.level === nbSubLvl)
    && (!qStr || s.name_en.toLowerCase().includes(qStr) || (s.name_bn || '').toLowerCase().includes(qStr) || s.group_name.toLowerCase().includes(qStr)));

  listEl.innerHTML = filtered.slice(0, 45).map(s => {
    const picked = nbSelectedSubs.includes(s.id);
    return `<button type="button" class="sub-opt ${picked ? 'picked' : ''}" onclick="toggleNbSub('${s.id}')">${picked ? '✓ ' : '+ '}[${esc(s.level.toUpperCase())}] ${esc(s.name_en)} ${s.name_bn ? '(' + esc(s.name_bn) + ')' : ''}</button>`;
  }).join('') || '<span class="muted">No matching subjects.</span>';
}
function toggleNbSub(id) {
  const i = nbSelectedSubs.indexOf(id);
  if (i >= 0) nbSelectedSubs.splice(i, 1); else nbSelectedSubs.push(id);
  renderNbSubs();
}
function filterNbSubs(v) { nbSubQ = v; renderNbSubs(); }
function setNbSubLvl(l) { nbSubLvl = l; renderNbSubs(); }
function renderNbStuChips() {
  const el = document.getElementById('nbStuChips'), cnt = document.getElementById('nbStuCount');
  if (!el) return;
  if (cnt) cnt.textContent = nbLinkedStudents.length + ' linked';
  el.innerHTML = nbLinkedStudents.map(u => `<span class="sub-sel-chip">${esc(u.name)} <button type="button" onclick="removeNbStudent('${u.id}')">×</button></span>`).join('')
    || '<span class="muted" style="font-size:12px">No registered student selected yet (offline mode if empty).</span>';
}
function removeNbStudent(id) { nbLinkedStudents = nbLinkedStudents.filter(x => x.id !== id); renderNbStuChips(); }
async function searchNbStudents() {
  const qStr = val('nbStuQ'), box = document.getElementById('nbStuRes');
  if (!qStr || qStr.length < 2) return toast('Type at least 2 letters of student name or email', 'bad');
  box.innerHTML = '<div class="muted">Searching...</div>';
  const { data, error } = await sb.rpc('search_registered_students', { p_q: qStr });
  if (error) { box.innerHTML = ''; return toast('Run Tuitly_V6_to_V10_AllInOne_Patch.sql in Supabase first', 'bad'); }
  if (!data || !data.length) { box.innerHTML = '<div class="muted">No registered account found — you can still create by name only.</div>'; return; }
  box.innerHTML = data.map(u => {
    const added = nbLinkedStudents.some(x => x.id === u.id);
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;background:var(--card);border:1px solid var(--line);border-radius:8px;margin-bottom:5px">
      <div style="min-width:0"><b style="font-size:13px">${esc(u.name || 'Student')}</b><div class="muted" style="font-size:11px">${esc(u.email_hint)} ${u.area ? '· ' + esc(u.area) : ''}</div></div>
      <button type="button" class="btn sm ${added ? 'ghost' : ''}" onclick="pickNbStudent('${u.id}',${jsq(u.name || 'Student')})">${added ? 'Added ✓' : '+ Connect'}</button>
    </div>`;
  }).join('');
}
function pickNbStudent(id, name) {
  if (!nbLinkedStudents.some(x => x.id === id)) nbLinkedStudents.push({ id, name });
  if (!val('nm') && val('ty') === 'single') document.getElementById('nm').value = name;
  renderNbStuChips();
  toast('Connected: ' + name, 'ok');
}

async function saveBatch() {
  if (!val('nm')) return toast('Enter a batch or student name', 'bad');
  if (flagOn('pro_limits') && !prof?.is_developer) {
    const { count } = await sb.from('batches').select('id', { count: 'exact', head: true }).eq('teacher_id', me.id).neq('status', 'archived');
    if ((count || 0) >= freeBatchLimit) return toast(`Free tier limit reached (${freeBatchLimit} active batches). Archive an old batch or upgrade to Pro.`, 'bad');
  }
  const mm = val('mm');
  const b = await q(sb.from('batches').insert({
    teacher_id: me.id, name: val('nm'), type: val('ty'), level: val('lv'),
    member_mode: mm, member_count: mm === 'count_only' ? 1 : 0,
    subject_ids: [...nbSelectedSubs], default_fee: +val('fe') || 0, fee_type: val('ft'), visibility: val('vi'), location: [val('lo'), readLocPicker('nb')].filter(Boolean).join(' · ') || null
  }).select().single());
  if (b.member_mode !== 'count_only') {
    if (nbLinkedStudents.length) {
      await q(sb.from('batch_members').insert(nbLinkedStudents.map(u => ({
        batch_id: b.id, member_type: 'linked', student_id: u.id, display_name: u.name, fee_amount: b.default_fee || 0
      }))));
      await sb.from('notifications').insert(nbLinkedStudents.map(u => ({
        user_id: u.id, title: 'Connected to Tuition!', body: (prof?.name || 'Your teacher') + ' connected you to "' + b.name + '"', type: 'enroll', ref_id: b.id
      })));
    } else if (b.type === 'single') {
      await q(sb.from('batch_members').insert({
        batch_id: b.id, member_type: 'named', student_id: null, display_name: b.name, fee_amount: b.default_fee || 0
      }));
    }
  }
  const nbDays = [...document.querySelectorAll('input[name=nbdw]:checked')].map(x => +x.value);
  let schedCnt = 0;
  for (const d of nbDays) {
    const st = val('nbrs_' + d) || '16:30', en = val('nbre_' + d) || '18:00';
    try {
      const scRow = await q(sb.from('schedules').insert({
        batch_id: b.id, teacher_id: me.id, days_of_week: [d],
        subject_id: nbSelectedSubs[0] || null, start_time: st, end_time: en || null, place: b.location || null
      }).select().single());
      const gn = await sb.rpc('generate_sessions', { p_schedule: scRow.id, p_from: today(), p_to: addDays(30) });
      schedCnt += (+gn.data || 0);
    } catch (_) {}
  }
  nbSelectedSubs = []; nbSubQ = ''; nbLinkedStudents = [];
  toast(schedCnt ? `Created ${b.name} + ${schedCnt} classes scheduled!` : 'Created ' + b.name, 'ok');
  go('batch', { id: b.id });
}

async function batchView() {
  const b = await q(sb.from('batches').select('*').eq('id', view.id).single());
  if ((tab === 'exams' && !flagOn('exam_marks')) || (tab === 'homework' && !flagOn('homework_tracker')) || (tab === 'syllabus' && !flagOn('syllabus_tracker'))) tab = 'members';
  const body = tab === 'members' ? await membersTab(b)
    : tab === 'classes' ? await classesTab(b)
    : tab === 'exams' ? await examsTabView(sb, q, b, allSubs)
    : tab === 'homework' ? await homeworkTabView(sb, q, b)
    : tab === 'syllabus' ? await syllabusTabView(sb, b)
    : await feesTab(b);
  shell(`<button class="back" onclick="go('home')">← Back to Batches</button>
  <div class="card">
    <div class="page-head" style="margin-bottom:4px">
      <div>
        <h2>${esc(b.name)}</h2>
        <div class="badges" style="margin-top:6px">${tag(b.type)} ${b.level ? tag(b.level) : ''} ${tag(b.visibility)} ${tag(b.fee_type)} ${b.status === 'archived' ? tag('archived') : ''}</div>
        <div class="muted" style="font-size:12.5px;margin-top:5px">💳 Default Fee: <b>${taka(b.default_fee)}</b>${b.location ? ' · 📍 ' + esc(b.location) : ''}</div>
      </div>
      <div class="badges">
        <button class="btn sm" onclick="openBatchChat('${b.id}')">${getLang() === 'bn' ? 'চ্যাট' : 'Chat'}</button>
        <button class="btn sm ghost" onclick="openInviteByMsgModal('${b.id}',${jsq(b.name)})">${getLang() === 'bn' ? 'ইনভাইট' : 'Invite'}</button>
        <details class="more"><summary class="btn sm ghost">${getLang() === 'bn' ? 'আরও' : 'More'}</summary><div>
          ${b.type === 'single' ? `<button class="btn sm ghost" onclick="convertToBatchModal('${b.id}')">Convert to Batch</button>` : ''}
          <button class="btn sm ghost" onclick="pauseBatchMonthModal('${b.id}')">⏸️ Pause / Month Off</button>
          <button class="btn sm ghost" onclick="editBatchModal('${b.id}')">${getLang() === 'bn' ? 'এডিট' : 'Edit'}</button>
          <button class="btn sm ghost" onclick="toggleBatchArchive('${b.id}','${b.status}')">${b.status === 'archived' ? 'Reopen' : 'Archive'}</button>
          <button class="btn sm danger" onclick="deleteBatchPerm('${b.id}')">${getLang() === 'bn' ? 'ডিলিট' : 'Delete'}</button>
        </div></details>
      </div>
    </div>
    <div class="tabs">${['members', 'classes', 'fees', ...(flagOn('exam_marks') ? ['exams'] : []), ...(flagOn('homework_tracker') ? ['homework'] : []), ...(flagOn('syllabus_tracker') ? ['syllabus'] : [])].map(x => `<button class="${x === tab ? 'on' : ''}" onclick="setTab('${x}')">${esc(t(x))}</button>`).join('')}</div>
    ${body}
  </div>`);
}

async function toggleBatchArchive(id, status) {
  const next = status === 'archived' ? 'running' : 'archived';
  if (next === 'archived' && !await ask('Archive this batch?', [{ type: 'note', label: 'It moves to Archived. All past fee, class, and attendance records stay safe.' }], 'Archive Batch')) return;
  await q(sb.from('batches').update({ status: next, archived_at: next === 'archived' ? new Date().toISOString() : null }).eq('id', id));
  toast(next === 'archived' ? 'Batch archived (data preserved)' : 'Batch reopened', 'ok');
  draw();
}
async function deleteBatchPerm(id) {
  if (!await ask('Delete this batch permanently?', [{ type: 'note', label: 'WARNING: This permanently deletes the batch, members, schedule, fees, and chat. Use Archive instead if you want to keep old history.' }], 'Delete Permanently')) return;
  const { error } = await sb.rpc('delete_batch_permanently', { p_batch: id });
  if (error) return toast('Run Tuitly_V6_Patch.sql in Supabase SQL Editor first: ' + error.message, 'bad');
  toast('Batch deleted permanently');
  go('home');
}

async function membersTab(b) {
  if (b.member_mode === 'count_only') {
    return `<div class="card" style="background:var(--bg)">
      <div class="row">
        <div><b>Count-Only Mode</b><div class="muted">Expected total: <b>${taka((+b.default_fee || 0) * (+b.member_count || 0))}</b></div></div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px">
          <button class="btn sm ghost" onclick="setCount('${b.id}',${Math.max(0, (+b.member_count || 0) - 1)})">−</button>
          <b style="font-size:20px">${b.member_count || 0}</b>
          <button class="btn sm ghost" onclick="setCount('${b.id}',${(+b.member_count || 0) + 1})">+</button>
        </div>
      </div>
      <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="muted" style="font-size:12px">Student-er nam add korte ba registered account connect korte chaile Named/Linked Mode-e switch koro.</span>
        <button type="button" class="btn sm" onclick="switchToNamedMode('${b.id}')">👤 Switch to Named / Linked Members</button>
      </div>
    </div>`;
  }
  const ms = await q(sb.from('batch_members').select('*').eq('batch_id', b.id).eq('status', 'active').order('joined_at'));
  const addCardsHtml = `<div class="grid2" style="margin-top:10px;margin-bottom:12px">
    <div class="card" style="margin:0;background:var(--g-soft);border-color:var(--line)">
      <label style="color:var(--g)">1. Add Registered Tuitly Student (Direct)</label>
      <div class="row"><input id="stuSearch" placeholder="Search by name or email..." style="margin:0" onkeydown="if(event.key==='Enter')searchRegStudents('${b.id}',${+b.default_fee || 0})"><button class="btn sm" style="flex:0 0 auto" onclick="searchRegStudents('${b.id}',${+b.default_fee || 0})">Search</button></div>
      <div id="stuSearchRes" style="margin-top:8px"></div>
    </div>
    <div class="card" style="margin:0;background:var(--bg)">
      <label>2. Add Offline Student (By Name + Invite Code)</label>
      <div class="row"><input id="mn" placeholder="Student name"><input id="mp" placeholder="Phone (optional)" inputmode="tel"></div>
      <div class="row"><input id="mf" type="number" inputmode="numeric" placeholder="Fee (blank = ${taka(b.default_fee)})" style="margin:0"><button class="btn sm" style="flex:0 0 auto" onclick="addMember('${b.id}')">+ Add Offline</button></div>
    </div>
  </div>`;
  const collapseAdd = b.type === 'single' && ms.length >= 1;
  return `${collapseAdd
    ? `<details class="card" style="margin-bottom:12px;padding:12px 14px"><summary style="cursor:pointer;font-weight:700;color:var(--g);font-size:13.5px">+ Add Another Student (Optional)</summary>${addCardsHtml}</details>`
    : addCardsHtml}
  ${b.type === 'single' && ms.length >= 2 ? `<div class="banner" style="margin:8px 0 12px">
    <div><b>Now ${ms.length} students in this Single Tuition!</b><div class="muted">Convert it to a Group Batch to rename it, set seats, or open public join requests — all past records stay safe.</div></div>
    <button class="btn sm" onclick="convertToBatchModal('${b.id}')">👥 Convert to Batch</button>
  </div>` : ''}
  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 12px;font-size:12.5px">
    <span class="tag">${ms.length} Active Member${ms.length === 1 ? '' : 's'}</span>
    <span class="tag ok">✓ ${ms.filter(x => x.student_id).length} Registered</span>
    <span class="tag warn">🟠 ${ms.filter(x => !x.student_id).length} Unregistered (Offline)</span>
    <span class="muted">Offline student pore register korle "Connect / Invite" diye ager history shoho adjust korte parba.</span>
  </div>
  <div class="grid2">${ms.map(m => {
    const isOffline = !m.student_id;
    const shareWa = isOffline ? wa(m.phone || '', `Assalamu Alaikum! Tuitly-te "${b.name}" batch-e join korar jonno ei Invite Code-ta use koro: ${m.invite_code} (Tuitly -> My Classes -> Join Batch). Link: https://rajansaha1025-oss.github.io/tuitly/`) : '';
    return `<div class="card" style="margin:0;${isOffline ? 'border-left:3px solid #D97706' : 'border-left:3px solid var(--g)'}">
      <div class="badges"><b>${esc(m.display_name)}</b>${isOffline ? tag('Offline · Not Linked', 'warn') : tag('✓ Account Linked', 'ok')}${b.cr_user_id && m.student_id === b.cr_user_id ? tag('CR', 'cr') : ''}</div>
      <div class="muted" style="margin-top:4px">${esc(m.phone || 'No phone')} · ${taka(m.fee_amount ?? b.default_fee)}${isOffline ? ` · Code: <code>${esc(m.invite_code)}</code>` : ''}</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        ${isOffline ? `<button class="btn sm" onclick="openLinkOfflineModal('${m.id}',${jsq(m.display_name || 'Student')},${jsq(b.name)},'${b.id}',${jsq(m.invite_code || '')})">🔗 Connect / Invite</button>` : ''}
        ${isOffline ? `<button class="btn sm ghost" onclick="copyCode(${jsq(m.invite_code)})">📋 Code</button>` : ''}
        ${shareWa ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(shareWa)}">Share Code</a>` : ''}
        <button class="link" onclick="editMemberFee('${m.id}',${jsq(m.display_name || 'Student')},${m.fee_amount ?? b.default_fee ?? 0})">✏️ Edit Fee</button>
        ${flagOn('guardian_link') ? `<button class="link" onclick="onOpenGuardianLink('${m.id}',${jsq(m.display_name || 'Student')},${jsq(m.phone || '')},${jsq(b.name)})">👨‍👩‍👧 Guardian Link</button>` : ''}
        ${m.student_id ? `<button class="link" onclick="setCR('${b.id}','${b.cr_user_id === m.student_id ? '' : m.student_id}')">${b.cr_user_id === m.student_id ? 'Remove CR' : 'Make CR'}</button>` : ''}
        <button class="link" onclick="leaveMember('${m.id}')">Remove (Keep History)</button>
        <button class="link" style="color:var(--bad)" onclick="deleteMemberPerm('${m.id}')">Delete</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}
async function setCount(bid, c) { await q(sb.from('batches').update({ member_count: c }).eq('id', bid)); draw(); }
async function switchToNamedMode(id) { await q(sb.from('batches').update({ member_mode: 'linked_or_named' }).eq('id', id)); toast('Switched to Named / Linked Members mode!', 'ok'); draw(); }
async function setCR(bid, uid) { await q(sb.from('batches').update({ cr_user_id: uid || null }).eq('id', bid)); toast(uid ? 'CR assigned' : 'CR removed', 'ok'); draw(); }
async function editMemberFee(mid, mname, curFee) {
  const r = await ask('Edit Individual Fee — ' + mname, [
    { name: 'f', type: 'number', label: 'Monthly / Cycle Fee for ' + mname + ' (৳)', value: curFee || 0 }
  ], 'Save Fee');
  if (!r) return;
  await q(sb.from('batch_members').update({ fee_amount: +r.f || 0 }).eq('id', mid));
  toast(mname + '-er fee updated!', 'ok'); draw();
}
async function addMember(bid) {
  if (!val('mn')) return toast('Enter the student name', 'bad');
  await q(sb.from('batch_members').insert({ batch_id: bid, member_type: 'named', display_name: val('mn'), phone: val('mp') || null, fee_amount: val('mf') === '' ? null : +val('mf') }));
  toast('Student added!', 'ok'); draw();
}
async function leaveMember(id) {
  if (!await ask('Archive this student?', [{ type: 'note', label: 'Their fee and class history stays saved.' }], 'Archive')) return;
  await q(sb.from('batch_members').update({ status: 'archived', left_at: new Date().toISOString() }).eq('id', id));
  toast('Student archived'); draw();
}
function copyCode(c) {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(c).then(() => toast('Copied code: ' + c, 'ok'));
  else toast('Code: ' + c, 'ok');
}
async function searchRegStudents(bid, defFee) {
  const qStr = val('stuSearch');
  const box = document.getElementById('stuSearchRes');
  if (!qStr || qStr.length < 2) return toast('Type at least 2 letters of name or email', 'bad');
  box.innerHTML = '<div class="muted">Searching...</div>';
  const [{ data, error }, curRes] = await Promise.all([
    sb.rpc('search_registered_students', { p_q: qStr }),
    sb.from('batch_members').select('student_id').eq('batch_id', bid).eq('status', 'active').not('student_id', 'is', null)
  ]);
  if (error) { box.innerHTML = ''; return toast('Run Tuitly_V6_Patch.sql in Supabase first', 'bad'); }
  if (!data || !data.length) { box.innerHTML = '<div class="muted">No registered Tuitly user found. Add them as Offline Student instead.</div>'; return; }
  const existingIds = new Set((curRes?.data || []).map(r => r.student_id));
  box.innerHTML = data.map(u => {
    const already = existingIds.has(u.id);
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;background:var(--card);border:1px solid var(--line);border-radius:8px;margin-bottom:5px">
      <div style="min-width:0"><b style="font-size:13px">${esc(u.name || 'User')}</b><div class="muted" style="font-size:11px">${esc(u.email_hint)} ${u.area ? '· ' + esc(u.area) : ''}</div></div>
      <div style="display:flex;gap:5px;flex:0 0 auto">
        ${already
          ? `<span class="tag public">✓ Already Added</span>`
          : `<button class="btn sm" onclick="addLinkedStudent('${bid}','${u.id}',${jsq(u.name || 'Student')},${defFee})">+ Add</button>
             <button class="btn sm ghost" onclick="sendChatInvite('${bid}','${u.id}',${jsq(u.name || 'Student')},'')">📩 Invite</button>`}
      </div>
    </div>`;
  }).join('');
}
async function addLinkedStudent(bid, sid, sname, defFee) {
  const r = await ask('Add ' + sname + ' to Batch', [{ name: 'f', type: 'number', label: 'Agreed Fee (৳)', value: defFee }], 'Add Student');
  if (!r) return;
  await q(sb.from('batch_members').insert({ batch_id: bid, member_type: 'linked', student_id: sid, display_name: sname, fee_amount: +r.f || defFee }));
  await sb.from('notifications').insert({ user_id: sid, title: 'Added to a Batch!', body: 'Your teacher added you directly to a batch on Tuitly.', type: 'enroll', ref_id: bid });
  toast(sname + ' added & linked!', 'ok'); draw();
}
async function deleteMemberPerm(id) {
  if (!await ask('Delete this student permanently?', [{ type: 'note', label: 'Removes this student and their fee/attendance rows from this batch. Use Archive to keep old fee records.' }], 'Delete')) return;
  const { error } = await sb.rpc('delete_member_permanently', { p_member: id });
  if (error) return toast('Run Tuitly_V6_Patch.sql in Supabase first: ' + error.message, 'bad');
  toast('Student deleted permanently'); draw();
}

async function openLinkOfflineModal(memberId, offlineName, batchName, batchId = '', inviteCode = '') {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" style="max-width:520px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
      <h3 style="margin:0">🔗 Connect Registered Account</h3>
      <button class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:12.5px;color:#14532D">
      <b>Offline Record:</b> ${esc(offlineName)} (${esc(batchName)})<br>
      <span style="opacity:.9">✓ Past schedule, attendance &amp; fee records will stay 100% intact and automatically sync to this student's Tuitly app.</span>
    </div>
    <label>Search Registered Tuitly Student (Name, Email, School or Area)</label>
    <div class="row" style="margin-bottom:10px">
      <input id="linkStuQ" value="${esc(offlineName)}" placeholder="Type student name or email..." style="margin:0">
      <button class="btn sm" style="flex:0 0 auto" id="linkStuBtn">Search</button>
    </div>
    <div id="linkStuRes" style="max-height:280px;overflow-y:auto"><div class="muted">Searching matching accounts...</div></div>
    <button class="btn ghost full" style="margin-top:12px" data-close>Cancel</button>
  </div>`;
  document.body.appendChild(m);

  const qInput = m.querySelector('#linkStuQ');
  const resBox = m.querySelector('#linkStuRes');
  const runSearch = async () => {
    const qStr = (qInput.value || '').trim();
    resBox.innerHTML = '<div class="muted">Searching...</div>';
    let rows = [];
    const r1 = await sb.rpc('search_linkable_accounts', { p_q: qStr });
    if (!r1.error) {
      rows = r1.data || [];
    } else if (qStr.length >= 2) {
      const r2 = await sb.rpc('search_registered_students', { p_q: qStr });
      if (r2.error) { resBox.innerHTML = '<div class="muted" style="color:var(--bad)">Run Tuitly_V6_to_V12_AllInOne_Patch.sql in Supabase first.</div>'; return; }
      rows = r2.data || [];
    } else {
      resBox.innerHTML = '<div class="muted">Type at least 2 letters to search.</div>'; return;
    }
    if (!rows.length) {
      resBox.innerHTML = `<div class="muted" style="padding:10px 0">No matching registered Tuitly account found for "${esc(qStr)}". Try searching by email or ask the student to sign up on Tuitly first.</div>`;
      return;
    }
    resBox.innerHTML = rows.map(u => {
      const ini = (u.name || 'S').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
      const av = u.photo_url
        ? `<img src="${esc(u.photo_url)}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;flex:0 0 38px;border:1px solid var(--line)">`
        : `<div style="width:38px;height:38px;border-radius:50%;background:var(--g);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex:0 0 38px">${esc(ini)}</div>`;
      const meta = [u.class_level, u.institute, u.area, u.email_hint].filter(Boolean).join(' · ');
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 10px;background:#fff;border:1px solid var(--line);border-radius:10px;margin-bottom:7px">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          ${av}
          <div style="min-width:0">
            <b style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.name || 'Student')}</b>
            <div class="muted" style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(meta || 'Tuitly User')}</div>
          </div>
        </div>
        <div style="display:flex;gap:5px;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end">
          <button class="btn sm" data-link-uid="${u.id}" data-link-name="${esc(u.name || 'Student')}">Connect &amp; Sync</button>
          ${batchId ? `<button class="btn sm ghost" data-inv-uid="${u.id}" data-inv-name="${esc(u.name || 'Student')}" title="Send interactive Join Invitation in Tuitly Chat">📩 Invite in Msg</button>` : ''}
        </div>
      </div>`;
    }).join('');
  };

  m.querySelector('#linkStuBtn').onclick = runSearch;
  qInput.onkeydown = e => { if (e.key === 'Enter') runSearch(); };
  m.onclick = async e => {
    if (e.target === m || e.target.dataset.close !== undefined) { m.remove(); return; }
    const btn = e.target.closest('[data-link-uid]');
    if (btn) {
      const sid = btn.dataset.linkUid;
      const sname = btn.dataset.linkName;
      const ok = await ask('Connect & Sync Account?', [
        { type: 'note', label: `Connect offline student "${offlineName}" to registered account "${sname}" in "${batchName}"? All existing schedule, attendance & fee history will stay preserved and sync immediately.` }
      ], 'Connect & Sync');
      if (!ok) return;
      const { error } = await sb.rpc('link_offline_member', { p_member_id: memberId, p_student_id: sid });
      if (error) return toast(error.message.includes('function') ? 'Run Tuitly_V6_to_V12_AllInOne_Patch.sql in Supabase first' : error.message, 'bad');
      m.remove();
      toast(sname + ' connected & all history synced!', 'ok');
      draw();
    }
    const invBtn = e.target.closest('[data-inv-uid]');
    if (invBtn && batchId) {
      const sid = invBtn.dataset.invUid;
      const sname = invBtn.dataset.invName;
      m.remove();
      await sendChatInvite(batchId, sid, sname, inviteCode, batchName);
    }
  };
  runSearch();
}

async function openInviteByMsgModal(batchId, batchName) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" style="max-width:520px;width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
      <h3 style="margin:0">📩 Invite Student via In-App Message</h3>
      <button class="link" style="padding:0;font-size:18px" data-close>✕</button>
    </div>
    <p class="muted" style="margin:0 0 10px;font-size:12.5px">Send an interactive Join Invitation card for <b>${esc(batchName)}</b> directly to any registered student's Tuitly chat.</p>
    <label>Search Registered Student (Name, Email, School or Area)</label>
    <div class="row" style="margin-bottom:10px">
      <input id="invMsgQ" placeholder="Type student name or email..." style="margin:0">
      <button class="btn sm" style="flex:0 0 auto" id="invMsgBtn">Search</button>
    </div>
    <div id="invMsgRes" style="max-height:280px;overflow-y:auto"><div class="muted">Type a student name or click Search to browse registered accounts.</div></div>
    <button class="btn ghost full" style="margin-top:12px" data-close>Close</button>
  </div>`;
  document.body.appendChild(m);
  const qInput = m.querySelector('#invMsgQ');
  const resBox = m.querySelector('#invMsgRes');
  const runSearch = async () => {
    const qStr = (qInput.value || '').trim();
    resBox.innerHTML = '<div class="muted">Searching...</div>';
    let rows = [];
    const r1 = await sb.rpc('search_linkable_accounts', { p_q: qStr });
    if (!r1.error) rows = r1.data || [];
    else if (qStr.length >= 2) {
      const r2 = await sb.rpc('search_registered_students', { p_q: qStr });
      rows = r2.data || [];
    }
    if (!rows.length) { resBox.innerHTML = '<div class="muted" style="padding:10px 0">No matching registered student found.</div>'; return; }
    resBox.innerHTML = rows.map(u => {
      const ini = (u.name || 'S').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
      const av = u.photo_url
        ? `<img src="${esc(u.photo_url)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;flex:0 0 36px;border:1px solid var(--line)">`
        : `<div style="width:36px;height:36px;border-radius:50%;background:var(--g);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex:0 0 36px">${esc(ini)}</div>`;
      const meta = [u.class_level, u.institute, u.area, u.email_hint].filter(Boolean).join(' · ');
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;background:#fff;border:1px solid var(--line);border-radius:10px;margin-bottom:7px">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">${av}<div style="min-width:0"><b style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.name || 'Student')}</b><div class="muted" style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(meta || 'Tuitly User')}</div></div></div>
        <button class="btn sm" style="flex:0 0 auto" data-send-uid="${u.id}" data-send-name="${esc(u.name || 'Student')}">📩 Send Invite</button>
      </div>`;
    }).join('');
  };
  m.querySelector('#invMsgBtn').onclick = runSearch;
  qInput.onkeydown = e => { if (e.key === 'Enter') runSearch(); };
  m.onclick = async e => {
    if (e.target === m || e.target.dataset.close !== undefined) { m.remove(); return; }
    const btn = e.target.closest('[data-send-uid]');
    if (btn) {
      const sid = btn.dataset.sendUid;
      const sname = btn.dataset.sendName;
      m.remove();
      await sendChatInvite(batchId, sid, sname, '', batchName);
    }
  };
  runSearch();
}

async function sendChatInvite(batchId, studentId, studentName, inviteCode = '', batchName = '') {
  if (!batchName) {
    const b = await q(sb.from('batches').select('name').eq('id', batchId).single());
    batchName = b?.name || 'Tuition';
  }
  const r = await ask('Send Chat Invite to ' + studentName, [
    { name: 'note', label: 'Message (optional)', value: `Assalamu Alaikum ${studentName}! "${batchName}"-e join korar jonno niche "Accept & Join" click koro.` }
  ], '📩 Send Invite');
  if (!r) return;
  const rid = await q(sb.rpc('open_direct_chat', { other: studentId }));
  const safeName = String(batchName).replace(/[|\]\[]/g, ' ').trim();
  const payload = `[TUITLY_INVITE|${batchId}|${inviteCode || ''}|${safeName}] ${r.note || 'Join this tuition on Tuitly!'}`;
  await q(sb.from('messages').insert({ room_id: rid, sender_id: me.id, msg_type: 'text', body: payload }));
  toast('Invite sent to ' + studentName + ' in chat!', 'ok');
  go('chat', { room: rid });
}

async function acceptChatInvite(batchId, inviteCode, batchName) {
  const { error } = await sb.rpc('accept_chat_invite', { p_batch_id: batchId, p_code: inviteCode || null });
  if (error) {
    if (inviteCode && error.message.includes('function')) {
      const r2 = await sb.rpc('redeem_invite', { p_code: inviteCode });
      if (r2.error) return toast(r2.error.message, 'bad');
    } else {
      return toast(error.message.includes('function') ? 'Teacher needs to run Tuitly_V6_to_V13_AllInOne_Patch.sql in Supabase' : error.message, 'bad');
    }
  }
  toast('Joined "' + batchName + '"! Schedule & fee history synced.', 'ok');
  if (mode !== 'student') { mode = 'student'; try { localStorage.mode = 'student'; } catch (_) {} }
  go('home');
}

async function convertToBatchModal(bid) {
  const b = await q(sb.from('batches').select('*').eq('id', bid).single());
  const r = await ask('Convert Single Tuition → Group Batch', [
    { type: 'note', label: 'All existing student(s), class schedules, attendance, chat & fee history will stay 100% intact.' },
    { name: 'nm', label: 'New Batch Name', value: b.name.toLowerCase().includes('batch') ? b.name : (b.name + ' Batch') },
    { name: 'vis', type: 'select', label: 'Visibility', value: b.visibility || 'private', options: [['private', 'Private (Invite / Teacher Add Only)'], ['public', 'Public (Students Can Find & Request to Join)']] },
    { name: 'sl', type: 'number', label: 'Seat Limit (optional)', value: b.seat_limit || '', placeholder: 'e.g., 10' },
    { name: 'df', type: 'number', label: 'Default Monthly/Cycle Fee (৳)', value: b.default_fee || 0 }
  ], '👥 Convert to Batch');
  if (!r || !r.nm) return;
  await q(sb.from('batches').update({
    type: 'batch',
    name: r.nm.trim(),
    visibility: r.vis || 'private',
    seat_limit: r.sl ? +r.sl : null,
    default_fee: +r.df || 0
  }).eq('id', bid));
  toast('Converted to Group Batch! You can now add more students.', 'ok');
  draw();
}

async function editBatchModal(bid) {
  const b = await q(sb.from('batches').select('*').eq('id', bid).single());
  const r = await ask('Edit Tuition / Batch Details', [
    { name: 'nm', label: 'Tuition / Batch Name', value: b.name || '' },
    { name: 'ty', type: 'select', label: 'Type', value: b.type || 'batch', options: [['single', 'Single Student Tuition'], ['batch', 'Group Batch']] },
    { name: 'vis', type: 'select', label: 'Visibility', value: b.visibility || 'private', options: [['private', 'Private (Invite Only)'], ['public', 'Public (Listed in Explore)']] },
    { name: 'df', type: 'number', label: 'Default Fee (৳)', value: b.default_fee || 0 },
    { name: 'sl', type: 'number', label: 'Seat Limit (optional)', value: b.seat_limit || '' },
    { name: 'loc', label: 'Location / Area', value: b.location || '' }
  ], 'Save Changes');
  if (!r || !r.nm) return;
  await q(sb.from('batches').update({
    name: r.nm.trim(),
    type: r.ty || b.type,
    visibility: r.vis || b.visibility,
    default_fee: +r.df || 0,
    seat_limit: r.sl ? +r.sl : null,
    location: (r.loc || '').trim() || null
  }).eq('id', bid));
  toast('Tuition / Batch details updated!', 'ok');
  draw();
}

/* ===================== SCHEDULE: weekly routine · calendar · class log (V17) ===================== */
let schedWeek = null, schedMonth = null, lastSchedReport = '';
const ensuredBatches = new Set();
const sfmt = { fmtDate, hmRange };

async function loadSessionLinks(list) {
  const movedTo = {}, movedFrom = {};
  const tIds = [...new Set(list.filter(s => s.rescheduled_to_session_id).map(s => s.rescheduled_to_session_id))];
  const mIds = list.filter(s => s.is_makeup).map(s => s.id);
  const [targets, origins] = await Promise.all([
    tIds.length ? q(sb.from('class_sessions').select('id,session_date,start_time,end_time').in('id', tIds)) : [],
    mIds.length ? q(sb.from('class_sessions').select('id,session_date,rescheduled_to_session_id').in('rescheduled_to_session_id', mIds)) : []
  ]);
  const tById = Object.fromEntries(targets.map(t => [t.id, t]));
  list.forEach(s => { if (s.rescheduled_to_session_id && tById[s.rescheduled_to_session_id]) movedTo[s.id] = tById[s.rescheduled_to_session_id]; });
  origins.forEach(o => { movedFrom[o.rescheduled_to_session_id] = o; });
  return { movedTo, movedFrom };
}

function sessionCard(s, o = {}) {
  const m = STATUS_META[s.status] || STATUS_META.scheduled;
  const overdue = isOverdue(s, today());
  const desc = describeSession(s, o.links, sfmt);
  const acts = [];
  if (o.canAct && s.status === 'scheduled') acts.push(
    `<button class="btn sm" onclick="markHeld('${s.id}')">✅ Held</button>`,
    `<button class="btn sm gold" onclick="postponeClass('${s.id}')">🔁 Postpone</button>`,
    `<button class="btn sm ghost" onclick="cancelClass('${s.id}')">🚫 Class Off</button>`,
    `<button class="btn sm ghost" onclick="markMissed('${s.id}')">⚠️ Missed</button>`);
  if (o.attendanceBatch && ['scheduled', 'held', 'missed'].includes(s.status))
    acts.push(`<button class="btn sm ghost" onclick="openAttendance('${s.id}','${o.attendanceBatch}')">Attendance</button>`);
  if (o.canAct && s.status !== 'scheduled') acts.push(`<button class="btn sm ghost" onclick="reopenClass('${s.id}')">↩ Undo</button>`);
  return `<div class="card sess ${overdue ? 'overdue' : s.status}" style="margin:0">
    <div class="badges"><b>${fmtDate(s.session_date)}</b>${overdue ? tag('Needs update', 'rescheduled') : tag(m.label, m.cls)}${s.is_makeup ? tag('makeup') : ''}</div>
    <div class="sess-time">${hmRange(s.start_time, s.end_time)}</div>
    <div class="muted">${o.batchName ? `<b>${esc(o.batchName)}</b> · ` : ''}${esc(s.subjects?.name_en || 'General')}${s.place ? ' · ' + esc(s.place) : ''}</div>
    ${desc ? `<div class="sess-note">${esc(desc)}</div>` : ''}
    ${overdue ? '<div class="sess-note warn">⏰ Date has passed — mark it Held / Postponed / Class Off / Missed so your records stay accurate.</div>' : ''}
    ${acts.length ? `<div class="sess-acts">${acts.join('')}</div>` : ''}
  </div>`;
}

async function classesTab(b) {
  const canAct = b.teacher_id === me.id;
  if (canAct && !ensuredBatches.has(b.id)) {
    ensuredBatches.add(b.id);
    await sb.rpc('ensure_sessions', { p_batch: b.id, p_days: 30 }); // keeps the next 30 days generated; ignored if patch not run yet
  }
  const todayIso = today();
  const wk = schedWeek || weekStartIso(todayIso), wkEnd = addDaysIso(wk, 6);
  const ym = schedMonth || monthKey(todayIso);
  const [mFrom, mTo] = monthBounds(ym);
  const from = mFrom < wk ? mFrom : wk, to = mTo > wkEnd ? mTo : wkEnd;
  const [sc, ss, late, subs] = await Promise.all([
    q(sb.from('schedules').select('*,subjects(name_en)').eq('batch_id', b.id).eq('is_active', true)),
    q(sb.from('class_sessions').select('*,subjects(name_en)').eq('batch_id', b.id).gte('session_date', from).lte('session_date', to).order('session_date').order('start_time')),
    q(sb.from('class_sessions').select('*,subjects(name_en)').eq('batch_id', b.id).eq('status', 'scheduled').lt('session_date', todayIso).order('session_date').limit(15)),
    q(sb.from('subjects').select('id,name_en,name_bn,level').eq('is_active', true).order('level').order('sort_order'))
  ]);
  const links = await loadSessionLinks([...ss, ...late]);
  const card = s => sessionCard(s, { links, canAct, attendanceBatch: b.member_mode !== 'count_only' ? b.id : '' });
  const routine = weeklyRoutine(sc);
  const monthSessions = ss.filter(s => s.session_date >= mFrom && s.session_date <= mTo);
  const sum = summarize(monthSessions, todayIso);
  lastSchedReport = monthReportText(b.name, ym, sum);
  const lateIds = new Set(late.map(s => s.id));

  return `
  ${late.length ? `<div class="banner" style="background:#FEF2F2;border-color:#FECACA;flex-direction:column;align-items:stretch">
    <b>⏰ ${late.length} past class${late.length > 1 ? 'es are' : ' is'} not updated yet</b>
    <div class="muted">Mark what happened so attendance, fees and the class log stay correct.</div>
    <div class="grid2" style="margin-top:8px">${late.map(card).join('')}</div></div>` : ''}

  <div class="card">
    <div class="loc-head"><h3 style="margin:0">📅 Standard Weekly Routine</h3><span class="tag">${classesPerWeek(sc)} class${classesPerWeek(sc) === 1 ? '' : 'es'} / week</span></div>
    <div class="muted" style="margin:2px 0 10px">The fixed weekly plan. Week runs Saturday → Friday.</div>
    ${routine.map(d => `<div class="rrow"><b class="rday">${DAYS[d.dow]}</b><div class="rslots">${d.items.length
      ? d.items.map(i => `<span class="rchip">${hmRange(i.start, i.end)}${i.subject ? ' · ' + esc(i.subject) : ''}${canAct ? `<button type="button" class="link" aria-label="Remove slot" onclick="deleteRoutine('${i.id}')">✕</button>` : ''}</span>`).join('')
      : '<span class="muted">— no class</span>'}</div></div>`).join('')}
  </div>

  ${canAct && sc.length > 0 ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
    <button type="button" class="btn sm ghost" onclick="backfillPastClassesModal('${b.id}')">⏪ Fill Earlier Classes</button>
    <button type="button" class="btn sm ghost" onclick="pauseBatchMonthModal('${b.id}')">⏸️ Pause / Month Off</button>
    <button type="button" class="btn sm ghost" onclick="addSingleClassModal('${b.id}')">➕ Extra Class</button>
    ${flagOn('attendance_register') && b.member_mode !== 'count_only' ? `<button type="button" class="btn sm ghost" onclick="onOpenAttRegister('${b.id}')">🧾 Monthly Register</button>` : ''}
  </div>` : ''}
  ${canAct ? `<details ${sc.length === 0 ? 'open' : ''} class="card" style="background:var(--bg);${sc.length === 0 ? 'border:1.5px solid var(--g)' : ''}"><summary style="cursor:pointer;font-weight:700;color:var(--g)">＋ Add / Change Weekly Routine</summary>
    <div class="loc-head" style="margin-top:10px">
      <label style="margin:0">Pick days, then set each day's own time</label>
      <button type="button" class="btn sm ghost" onclick="addSingleClassModal('${b.id}')">➕ Extra Class</button>${flagOn('attendance_register') && b.member_mode !== 'count_only' ? ` <button type="button" class="btn sm ghost" onclick="onOpenAttRegister('${b.id}')">🧾 Monthly Register</button>` : ''}
    </div>
    <div class="fee-presets" style="margin:8px 0 6px">
      <button type="button" class="qr-chip" onclick="pickRoutinePreset('smw','dw')">Sat · Mon · Wed</button>
      <button type="button" class="qr-chip" onclick="pickRoutinePreset('stt','dw')">Sun · Tue · Thu</button>
      <button type="button" class="qr-chip" onclick="pickRoutinePreset('daily','dw')">Sat–Thu (6 days)</button>
      <button type="button" class="qr-chip" onclick="pickRoutinePreset('clear','dw')">Clear</button>
    </div>
    <div class="days">${WEEK_ORDER.map(i => `<label><input type="checkbox" name="dw" value="${i}" onchange="renderDayTimeRows()">${DAYS[i]}</label>`).join('')}</div>
    <div id="dayTimeRows" style="margin-bottom:8px"></div>
    <select id="rj"><option value="">Subject (optional)</option>${subs.map(s => `<option value="${s.id}">[${esc(s.level.toUpperCase())}] ${esc(s.name_en)} ${s.name_bn ? '(' + esc(s.name_bn) + ')' : ''}</option>`).join('')}</select>
    <input id="rp" placeholder="Place (home address, room, or online link)" value="${esc(b.location || '')}">
    <button class="btn full" onclick="addRoutine('${b.id}')">Save Routine &amp; Generate Next 30 Days</button>
  </details>` : ''}

  <div class="card">
    <div class="loc-head"><h3 style="margin:0">🗓️ Week Calendar</h3>
      <div class="navbtns"><button type="button" class="btn sm ghost" onclick="schedShiftWeek(-1)" aria-label="Previous week">◀</button><button type="button" class="btn sm ghost" onclick="schedThisWeek()">This week</button><button type="button" class="btn sm ghost" onclick="schedShiftWeek(1)" aria-label="Next week">▶</button></div></div>
    <div class="muted" style="margin:2px 0 10px">${fmtDate(wk)} → ${fmtDate(wkEnd)}</div>
    ${weekDates(wk).map(d => {
      const day = ss.filter(s => s.session_date === d && !lateIds.has(s.id));
      const lateDay = ss.filter(s => s.session_date === d && lateIds.has(s.id));
      const inRoutine = routine.some(r => r.dow === dowOf(d) && r.items.length);
      return `<div class="wkday ${d === todayIso ? 'is-today' : ''}"><div class="wkhead"><b>${fmtDate(d)}</b>${d === todayIso ? '<span class="tag active">Today</span>' : ''}</div>
        ${[...lateDay, ...day].length ? `<div class="grid2">${[...lateDay, ...day].map(card).join('')}</div>` : `<div class="muted" style="font-size:12.5px">${inRoutine ? 'No class scheduled for this day' : 'Off day — not in routine'}</div>`}</div>`;
    }).join('')}
  </div>

  <div class="card">
    <div class="loc-head"><h3 style="margin:0">📒 Class Log &amp; Hisab</h3>
      <div class="navbtns"><button type="button" class="btn sm ghost" onclick="schedShiftMonth(-1)" aria-label="Previous month">◀</button><b style="font-size:13px">${monthLabel(ym)}</b><button type="button" class="btn sm ghost" onclick="schedShiftMonth(1)" aria-label="Next month">▶</button></div></div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr);margin:10px 0">
      <div class="stat"><div class="lbl">✅ Held</div><div class="val ok">${sum.held}</div></div>
      <div class="stat"><div class="lbl">🔁 Postponed</div><div class="val warn">${sum.postponed}</div></div>
      <div class="stat"><div class="lbl">🚫 Class Off</div><div class="val bad">${sum.cancelled}</div></div>
      <div class="stat"><div class="lbl">⚠️ Missed</div><div class="val bad">${sum.missed}</div></div>
      <div class="stat"><div class="lbl">🕒 Upcoming</div><div class="val">${sum.upcoming}</div></div>
      <div class="stat"><div class="lbl">⏰ Not updated</div><div class="val ${sum.overdue ? 'warn' : ''}">${sum.overdue}</div></div>
    </div>
    <div class="prog-wrap"><div class="prog-meta"><span>Held rate</span><span>${sum.heldRate}% · ${sum.held} of ${sum.slots} classes</span></div><div class="prog-bar"><div class="prog-fill" style="width:${sum.heldRate}%"></div></div></div>
    <div style="margin:12px 0 4px;display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:13px">Every class this month</b><button type="button" class="btn sm wa" onclick="shareSchedReport()">📤 Share Report</button></div>
    ${monthSessions.map(s => { const m = STATUS_META[s.status]; const od = isOverdue(s, todayIso); const d = describeSession(s, links, sfmt);
      return `<div class="logrow ${od ? 'overdue' : s.status}"><div class="logdate"><b>${fmtDate(s.session_date)}</b><span>${hmRange(s.start_time, s.end_time)}</span></div>
        <div><div class="badges">${od ? tag('Needs update', 'rescheduled') : tag(m.label, m.cls)}${s.is_makeup ? tag('makeup') : ''}</div>${d ? `<div class="muted">${esc(d)}</div>` : ''}</div></div>`; }).join('')
      || '<p class="muted">No classes recorded for this month.</p>'}
  </div>`;
}
function schedShiftWeek(n) { schedWeek = addDaysIso(schedWeek || weekStartIso(today()), n * 7); draw(); }
function schedThisWeek() { schedWeek = null; draw(); }
function schedShiftMonth(n) { schedMonth = shiftMonth(schedMonth || monthKey(today()), n); draw(); }
function shareSchedReport() {
  if (!lastSchedReport) return;
  window.open('https://wa.me/?text=' + encodeURIComponent(lastSchedReport), '_blank', 'noopener');
}
function openBatchSchedule(bid) {
  go('batch', { id: bid, tab: 'classes' });
}
function pickRoutinePreset(preset, inputName) {
  const map = { smw: [6, 1, 3], stt: [0, 2, 4], daily: [6, 0, 1, 2, 3, 4], clear: [] };
  const want = new Set(map[preset] || []);
  document.querySelectorAll(`input[name="${inputName}"]`).forEach(cb => { cb.checked = want.has(+cb.value); });
  if (inputName === 'nbdw') renderNbDayTimes();
  else renderDayTimeRows();
}
function renderNbDayTimes() {
  const box = document.getElementById('nbDayTimeRows');
  if (!box) return;
  const checked = [...document.querySelectorAll('input[name=nbdw]:checked')].map(x => +x.value);
  if (!checked.length) { box.innerHTML = '<div class="muted" style="font-size:12px">Tap days above (or a quick preset) to set Start &amp; End time for each day.</div>'; return; }
  const prev = {};
  checked.forEach(d => {
    const sEl = document.getElementById('nbrs_' + d), eEl = document.getElementById('nbre_' + d);
    prev[d] = { s: sEl ? sEl.value : '16:30', e: eEl ? eEl.value : '18:00' };
  });
  box.innerHTML = checked.map(d => `<div class="row" style="margin-bottom:6px;background:var(--card);padding:7px 10px;border:1px solid var(--line);border-radius:10px">
    <b style="flex:0 0 46px;font-size:13px;color:var(--g)">${DAYS[d]}</b>
    <div><label style="margin:0 0 2px;font-size:11px">Start</label><input id="nbrs_${d}" type="time" value="${prev[d].s}" style="margin:0;padding:7px 9px"></div>
    <div><label style="margin:0 0 2px;font-size:11px">End</label><input id="nbre_${d}" type="time" value="${prev[d].e}" style="margin:0;padding:7px 9px"></div>
  </div>`).join('');
}
function renderDayTimeRows() {
  const box = document.getElementById('dayTimeRows');
  if (!box) return;
  const checked = [...document.querySelectorAll('input[name=dw]:checked')].map(x => +x.value);
  if (!checked.length) { box.innerHTML = '<div class="muted" style="font-size:12px">Check days above to set each day\'s exact time (e.g., Sun 4:30 PM, Tue 7:00 PM).</div>'; return; }
  const prev = {};
  checked.forEach(d => {
    const sEl = document.getElementById('rs_' + d), eEl = document.getElementById('re_' + d);
    prev[d] = { s: sEl ? sEl.value : '16:30', e: eEl ? eEl.value : '18:00' };
  });
  box.innerHTML = checked.map(d => `<div class="row" style="margin-bottom:6px;background:var(--card);padding:7px 10px;border:1px solid var(--line);border-radius:10px">
    <b style="flex:0 0 46px;font-size:13px;color:var(--g)">${DAYS[d]}</b>
    <div><label style="margin:0 0 2px;font-size:11px">Start</label><input id="rs_${d}" type="time" value="${prev[d].s}" style="margin:0;padding:7px 9px"></div>
    <div><label style="margin:0 0 2px;font-size:11px">End</label><input id="re_${d}" type="time" value="${prev[d].e}" style="margin:0;padding:7px 9px"></div>
  </div>`).join('');
}

async function addRoutine(bid) {
  const days = [...document.querySelectorAll('input[name=dw]:checked')].map(x => +x.value);
  if (!days.length) return toast('Pick at least one day of the week', 'bad');
  if (flagOn('clash_detector')) {
    const slots = days.map(d => ({ dow: d, start: val('rs_' + d) || '16:00', end: val('re_' + d) || null }));
    if (!await checkRoutineClash(sb, me.id, bid, slots)) return;
  }
  let totalCreated = 0;
  for (const d of days) {
    const st = val('rs_' + d), en = val('re_' + d);
    if (!st) return toast('Set start time for ' + DAYS[d], 'bad');
    const s = await q(sb.from('schedules').insert({
      batch_id: bid, teacher_id: me.id, days_of_week: [d],
      subject_id: val('rj') || null, start_time: st, end_time: en || null, place: val('rp') || null
    }).select().single());
    const n = await q(sb.rpc('generate_sessions', { p_schedule: s.id, p_from: today(), p_to: addDays(30) }));
    totalCreated += (+n || 0);
  }
  toast(totalCreated + ' classes scheduled for next 30 days!', 'ok'); draw();
}

async function deleteRoutine(scId) {
  const r = await ask('Remove this routine slot?', [{ type: 'note', label: 'Future upcoming classes from this slot are removed. Held / postponed / class-off history stays saved.' }], 'Remove');
  if (!r) return;
  const { error } = await sb.rpc('remove_routine', { p_schedule: scId });
  if (error) await q(sb.from('schedules').update({ is_active: false }).eq('id', scId)); // fallback if V17 patch not run yet
  ensuredBatches.clear();
  toast('Routine slot removed', 'ok'); draw();
}

async function backfillPastClassesModal(bid) {
  const curMonthStart = today().slice(0, 7) + '-01';
  const yest = addDays(-1);
  const defaultFrom = curMonthStart <= yest ? curMonthStart : yest;
  const r = await ask('Fill Earlier Classes from Routine', [
    { name: 'from', type: 'date', label: 'From Date', value: defaultFrom },
    { name: 'to', type: 'date', label: 'To Date', value: yest },
    { name: 'st', type: 'select', label: 'Mark Added Classes As', options: [['held', '✅ Held (Already Taken)'], ['scheduled', '📅 Upcoming (Mark Manually)']] }
  ], 'Fill Classes');
  if (!r || !r.from || !r.to) return;
  if (r.from > r.to) return toast('From Date must be on or before To Date', 'bad');

  const [scs, existing] = await Promise.all([
    q(sb.from('schedules').select('*').eq('batch_id', bid).eq('is_active', true)),
    q(sb.from('class_sessions').select('schedule_id,session_date,start_time').eq('batch_id', bid).gte('session_date', r.from).lte('session_date', r.to))
  ]);
  if (!scs.length) return toast('Add a weekly routine first so Tuitly knows which days to fill!', 'bad');

  const existKey = new Set(existing.map(e => `${e.schedule_id || ''}|${e.session_date}`));
  const existDateTime = new Set(existing.map(e => `${e.session_date}|${String(e.start_time || '').slice(0, 5)}`));
  const rows = [];
  let cur = r.from;
  let guard = 0;
  while (cur <= r.to && guard++ < 95) {
    const dow = dowOf(cur);
    for (const s of scs) {
      if (Array.isArray(s.days_of_week) && s.days_of_week.includes(dow)) {
        const k1 = `${s.id}|${cur}`;
        const k2 = `${cur}|${String(s.start_time || '').slice(0, 5)}`;
        if (!existKey.has(k1) && !existDateTime.has(k2)) {
          existKey.add(k1);
          existDateTime.add(k2);
          rows.push({
            schedule_id: s.id,
            batch_id: bid,
            teacher_id: me.id,
            subject_id: s.subject_id || null,
            session_date: cur,
            start_time: s.start_time,
            end_time: s.end_time || null,
            place: s.place || null,
            status: r.st === 'held' ? 'held' : 'scheduled'
          });
        }
      }
    }
    cur = addDaysIso(cur, 1);
  }
  if (!rows.length) return toast('No missing routine classes found in that date range', 'ok');
  await q(sb.from('class_sessions').insert(rows));
  toast(`✅ ${rows.length} past class${rows.length === 1 ? '' : 'es'} added (${fmtDate(r.from)} → ${fmtDate(r.to)})!`, 'ok');
  draw();
}

async function addSingleClassModal(bid) {
  const r = await ask('➕ Add Extra Class (Outside Routine)', [
    { type: 'note', label: 'Record an extra or makeup class on any day. It counts automatically in Teacher & Student Class Summaries.' },
    { name: 'dt', type: 'date', label: 'Class Date', value: today() },
    { name: 'stStatus', type: 'select', label: 'Class Status', options: [['held', '✅ Already Taught (Count as Held)'], ['scheduled', '📅 Upcoming Extra Class']] },
    { name: 'st', type: 'time', label: 'Start Time', value: '17:00' },
    { name: 'en', type: 'time', label: 'End Time (optional)', value: '18:30' },
    { name: 'sj', type: 'select', label: 'Subject (optional)', options: [['', 'General'], ...allSubs.filter(s => s.is_active).map(s => [s.id, `[${s.level.toUpperCase()}] ${s.name_en}`])] },
    { name: 'pl', label: 'Note / Place (optional)', placeholder: 'e.g., Exam prep / Makeup class' }
  ], 'Save Extra Class');
  if (!r || !r.dt || !r.st) return;
  if (r.stStatus === 'scheduled' && flagOn('clash_detector')) {
    if (!await checkDateClash(sb, me.id, bid, r.dt, r.st, r.en || null)) return;
  }
  await q(sb.from('class_sessions').insert({
    batch_id: bid, teacher_id: me.id, subject_id: r.sj || null,
    session_date: r.dt, start_time: r.st, end_time: r.en || null,
    place: r.pl || null, status: r.stStatus || 'held', is_makeup: true
  }));
  toast(`✅ Extra class saved (${r.stStatus === 'scheduled' ? 'Upcoming' : 'Held'}) for ${fmtDate(r.dt)}!`, 'ok'); draw();
}

async function quickExtraClassModal() {
  const bs = await q(sb.from('batches').select('id,name').eq('teacher_id', me.id).neq('status', 'archived').order('name'));
  if (!bs.length) return toast('Create a tuition or batch first', 'bad');
  const r = await ask('➕ Record Extra Class', [
    { type: 'note', label: 'Taught outside your normal routine? Pick the tuition & date — it counts immediately in Class Summary.' },
    { name: 'bid', type: 'select', label: 'Tuition / Batch', options: bs.map(b => [b.id, b.name]) },
    { name: 'dt', type: 'date', label: 'Class Date', value: today() },
    { name: 'stStatus', type: 'select', label: 'Class Status', options: [['held', '✅ Already Taught (Held)'], ['scheduled', '📅 Upcoming Extra Class']] },
    { name: 'st', type: 'time', label: 'Start Time', value: '17:00' },
    { name: 'en', type: 'time', label: 'End Time (optional)', value: '18:30' },
    { name: 'pl', label: 'Note (optional)', placeholder: 'e.g., Extra class before exam' }
  ], 'Save Extra Class');
  if (!r || !r.bid || !r.dt || !r.st) return;
  await q(sb.from('class_sessions').insert({
    batch_id: r.bid, teacher_id: me.id,
    session_date: r.dt, start_time: r.st, end_time: r.en || null,
    place: r.pl || null, status: r.stStatus || 'held', is_makeup: true
  }));
  toast(`✅ Extra class recorded (${r.stStatus === 'scheduled' ? 'Upcoming' : 'Held'})!`, 'ok');
  draw();
}

function dismissQuickGuide(key) {
  try { localStorage.setItem('tuitly_guide_' + key, '1'); } catch (_) {}
  document.getElementById('guide_' + key)?.remove();
}
function isGuideDismissed(key) {
  try { return localStorage.getItem('tuitly_guide_' + key) === '1'; } catch (_) { return false; }
}
async function markHeld(id) { await q(sb.from('class_sessions').update({ status: 'held' }).eq('id', id)); toast('Marked Held', 'ok'); draw(); }
async function schedRpc(name, args, okMsg) {
  const { error } = await sb.rpc(name, args);
  if (error) return toast(/function|schema cache/i.test(error.message) ? 'Run Tuitly_V17_Hardening_and_Schedule_Patch.sql in Supabase first' : error.message, 'bad');
  toast(okMsg, 'ok'); draw();
}
async function postponeClass(id) {
  const s = await q(sb.from('class_sessions').select('*').eq('id', id).single());
  const nd = addDaysIso(s.session_date, 1);
  const r = await ask('Postpone — ' + fmtDate(s.session_date), [
    { type: 'note', label: 'Students are notified. The original class is logged as "Postponed" and a makeup class is created on the new date.' },
    { name: 'p', type: 'select', label: 'Move to', value: 'makeup', options: [['makeup', 'A specific date'], ['extend', 'End of routine (next routine day)']] },
    { name: 'd', type: 'date', label: 'New date (for specific date)', value: nd < today() ? today() : nd },
    { name: 't', type: 'time', label: 'New start time', value: String(s.start_time || '').slice(0, 5) },
    { name: 'e', type: 'time', label: 'New end time (optional)', value: String(s.end_time || '').slice(0, 5) },
    { name: 'rs', label: 'Reason (optional)', placeholder: 'e.g., Teacher unwell / Exam week' }
  ], 'Postpone & Notify');
  if (!r) return;
  if (r.p === 'makeup' && !r.d) return toast('Pick the new date', 'bad');
  await schedRpc('mark_session_missed', { p_session: id, p_policy: r.p, p_reason: r.rs || null, p_date: r.p === 'makeup' ? r.d : null, p_start: r.t || null, p_end: r.e || null }, 'Class postponed & students notified');
}
async function cancelClass(id) {
  const s = await q(sb.from('class_sessions').select('session_date').eq('id', id).single());
  const r = await ask('Class Off — ' + fmtDate(s.session_date), [
    { type: 'note', label: 'No class on this day and no makeup. Students are notified and it is logged as "Class Off".' },
    { name: 'rs', label: 'Reason (optional)', placeholder: 'e.g., Holiday / Eid / Strike' }
  ], 'Mark Class Off');
  if (!r) return;
  await schedRpc('cancel_session', { p_session: id, p_reason: r.rs || null }, 'Marked Class Off & students notified');
}
async function markMissed(id) {
  const r = await ask('Mark as Missed', [
    { type: 'note', label: 'The class did not happen and no makeup is planned. (Use Postpone if you will take it on another day.)' },
    { name: 'rs', label: 'Reason (optional)', placeholder: 'e.g., Heavy rain' }
  ], 'Mark Missed');
  if (!r) return;
  await schedRpc('mark_session_missed', { p_session: id, p_policy: 'skip', p_reason: r.rs || null, p_date: null, p_start: null, p_end: null }, 'Marked Missed');
}
async function reopenClass(id) {
  const r = await ask('Undo this status?', [
    { type: 'note', label: 'The class goes back to "Upcoming". If it was postponed and the makeup class has not happened yet, the makeup is removed.' }
  ], 'Yes, Undo');
  if (!r) return;
  await schedRpc('reopen_session', { p_session: id }, 'Class reset to Upcoming');
}
async function openAttendance(sid, bid) {
  if (flagOn('quick_attendance')) return await openQuickAttendanceModal(sb, q, prof, sid, bid);
  const [ms, att] = await Promise.all([
    q(sb.from('batch_members').select('id,display_name').eq('batch_id', bid).eq('status', 'active')),
    q(sb.from('attendance').select('member_id,status').eq('session_id', sid))
  ]);
  const map = Object.fromEntries(att.map(a => [a.member_id, a.status]));
  const r = await ask('Class Attendance', ms.map(m => ({
    name: m.id, type: 'select', label: m.display_name, value: map[m.id] || 'present',
    options: [['present', 'Present'], ['absent', 'Absent'], ['late', 'Late']]
  })), 'Save Attendance');
  if (!r) return;
  await q(sb.from('attendance').upsert(ms.map(m => ({ session_id: sid, member_id: m.id, status: r[m.id] || 'present' })), { onConflict: 'session_id,member_id' }));
  toast('Attendance saved!', 'ok');
}

function setFeeFilter(f) { feeFilter = f; draw(); }
async function feesTab(b) {
  const [fs, ms] = await Promise.all([
    q(sb.from('fees').select('*,batch_members(display_name,phone,student_id)').eq('batch_id', b.id).order('created_at', { ascending: false }).limit(80)),
    b.member_mode === 'count_only' ? Promise.resolve([]) : q(sb.from('batch_members').select('id,display_name,fee_amount,student_id').eq('batch_id', b.id).eq('status', 'active').order('joined_at'))
  ]);
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const paid = fs.reduce((a, f) => a + +f.amount_paid, 0), due = fs.reduce((a, f) => a + rem(f), 0);
  const expected = b.member_mode === 'count_only'
    ? (+b.default_fee || 0) * (+b.member_count || 0)
    : ms.reduce((a, m) => a + (+(m.fee_amount ?? b.default_fee) || 0), 0);
  const period = today().slice(0, 7);

  const filtered = fs.filter(f => {
    if (feeFilter === 'person') return !!f.member_id;
    if (feeFilter === 'batch') return !f.member_id;
    if (feeFilter === 'due') return f.status !== 'paid';
    return true;
  });

  return `<div class="stats" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
    <div class="stat"><div class="lbl">Collected</div><div class="val ok">${taka(paid)}</div></div>
    <div class="stat"><div class="lbl">Remaining Due</div><div class="val warn">${taka(due)}</div></div>
    <div class="stat"><div class="lbl">Expected / Period</div><div class="val">${taka(expected)}</div><div class="sub">${b.member_mode === 'count_only' ? (b.member_count || 0) + ' count' : ms.length + ' active members'}</div></div>
  </div>
  <div class="card" style="background:#F8FAFC;margin-bottom:12px">
    <div style="font-weight:700;font-size:13px;margin-bottom:8px">Choose Fee Accounting Mode (Per-Person or Full-Batch)</div>
    <div class="badges">
      ${b.fee_type !== 'cycle_12' && b.member_mode !== 'count_only' ? `<button class="btn sm" onclick="genFees('${b.id}','${period}')">👤 Generate Per-Person (${period})</button>` : ''}
      ${b.fee_type !== 'cycle_12' && b.member_mode === 'count_only' ? `<button class="btn sm" onclick="genFees('${b.id}','${period}')">👥 Generate Batch Fee (${period})</button>` : ''}
      <button class="btn sm ghost" onclick="addFullBatchFeeModal('${b.id}',${jsq(b.name)},${expected || b.default_fee || 0},'${period}')">👥 + Full-Batch Fee</button>
      ${b.member_mode !== 'count_only' && ms.length ? `<button class="btn sm ghost" onclick="addSingleMemberFeeModal('${b.id}','${period}')">➕ Single Student Fee</button>` : ''}
    </div>
    ${b.fee_type === 'cycle_12' ? '<div class="muted" style="margin-top:6px;font-size:12px">12-Class Cycle: Fees also auto-generate on every 12th Held class, or add manual Per-Person / Full-Batch fee above anytime.</div>' : ''}
  </div>
  <div class="tabs" style="max-width:440px;margin-bottom:10px">
    <button class="${feeFilter === 'all' ? 'on' : ''}" onclick="setFeeFilter('all')">All (${fs.length})</button>
    <button class="${feeFilter === 'person' ? 'on' : ''}" onclick="setFeeFilter('person')">Per-Person (${fs.filter(f => !!f.member_id).length})</button>
    <button class="${feeFilter === 'batch' ? 'on' : ''}" onclick="setFeeFilter('batch')">Full-Batch (${fs.filter(f => !f.member_id).length})</button>
    <button class="${feeFilter === 'due' ? 'on' : ''}" onclick="setFeeFilter('due')">Due (${fs.filter(f => f.status !== 'paid').length})</button>
  </div>
  <div class="grid2">${filtered.map(f => {
    const isFull = !f.member_id;
    const name = isFull ? 'Full Batch Fee (' + b.name + ')' : (f.batch_members?.display_name || 'Student');
    const isOff = !isFull && !f.batch_members?.student_id;
    const link = f.status !== 'paid' && !isFull && wa(f.batch_members?.phone, `Assalamu Alaikum, ${name}-er ${f.billing_period} tuition fee ${taka(rem(f))} baki ache.${payLine()} - ${prof.name || 'Teacher'}`);
    return `<div class="card" style="margin:0">
      <div class="badges"><b>${esc(name)}</b>${tag(f.status)}${isFull ? tag('Full Batch') : (isOff ? tag('Offline', 'warn') : tag('Linked', 'ok'))}</div>
      <div class="muted" style="margin-top:4px">${esc(f.billing_period)}: <b>${taka(f.amount_paid)}</b> paid of <b>${taka(+f.amount_due - +f.discount)}</b>${+f.discount > 0 ? ` (Discount ${taka(f.discount)})` : ''}</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        ${f.status !== 'paid' ? `<button class="btn sm" onclick="receive('${f.id}',${rem(f)})">Record Payment</button>` : ''}
        <button class="link" onclick="manageFeeModal('${f.id}')">✏️ Edit / Payments</button>
        ${flagOn('fee_receipt') && +f.amount_paid > 0 ? `<button class="btn sm ghost" onclick="onOpenReceipt('${f.id}',${jsq(b.name)},${jsq(name)},${jsq(f.batch_members?.phone || '')})">🧾 Receipt</button>` : ''}
        ${link ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(link)}">WhatsApp</a>` : ''}
      </div>
    </div>`;
  }).join('') || emptyState('💳', 'No fee records found', 'Use Generate Per-Person or + Full-Batch Fee above to start tracking payments and dues.')}</div>`;
}
async function addFullBatchFeeModal(bid, bname, defaultAmt, defPeriod) {
  const r = await ask('Add Full-Batch Lump-Sum Fee', [
    { type: 'note', label: 'Tracks ONE combined fee total for the whole "' + bname + '" batch (while keeping your full member list intact).' },
    { name: 'p', label: 'Billing Period / Label', value: defPeriod, placeholder: 'e.g., 2026-12 or Cycle-1' },
    { name: 'a', type: 'number', label: 'Total Full-Batch Fee (৳)', value: defaultAmt || 0 },
    { name: 'd', type: 'number', label: 'Discount (৳, optional)', value: 0 }
  ], 'Save Full-Batch Fee');
  if (!r || !r.p) return;
  const { error } = await sb.from('fees').insert({
    teacher_id: me.id, batch_id: bid, member_id: null,
    billing_period: r.p.trim(), amount_due: +r.a || 0, discount: +r.d || 0
  });
  if (error) return toast(error.message.includes('uq_fee') ? 'Full-Batch fee for "' + r.p + '" already exists!' : error.message, 'bad');
  toast('Full-Batch fee added!', 'ok'); draw();
}
async function addSingleMemberFeeModal(bid, defPeriod) {
  const ms = await q(sb.from('batch_members').select('id,display_name,fee_amount,student_id').eq('batch_id', bid).eq('status', 'active').order('joined_at'));
  if (!ms.length) return toast('Add a student first', 'bad');
  const r = await ask('Add Single Student Fee', [
    { name: 'm', type: 'select', label: 'Select Student', options: ms.map(x => [x.id, x.display_name + (x.student_id ? ' (Registered)' : ' (Offline)') + (x.fee_amount ? ' — ৳' + x.fee_amount : '')]) },
    { name: 'p', label: 'Billing Period / Label', value: defPeriod, placeholder: 'e.g., 2026-12 or Cycle-1' },
    { name: 'a', type: 'number', label: 'Fee Amount (৳)', value: ms[0].fee_amount || 0 },
    { name: 'd', type: 'number', label: 'Discount (৳, optional)', value: 0 }
  ], 'Add Fee');
  if (!r || !r.m || !r.p) return;
  const { error } = await sb.from('fees').insert({
    teacher_id: me.id, batch_id: bid, member_id: r.m,
    billing_period: r.p.trim(), amount_due: +r.a || 0, discount: +r.d || 0
  });
  if (error) return toast(error.message.includes('uq_fee') ? 'Fee for this student & period already exists!' : error.message, 'bad');
  toast('Student fee record added!', 'ok'); draw();
}
async function manageFeeModal(fid) {
  const [f, pays] = await Promise.all([
    q(sb.from('fees').select('*,batches(name),batch_members(display_name)').eq('id', fid).single()),
    q(sb.from('fee_payments').select('*').eq('fee_id', fid).order('paid_at', { ascending: false }))
  ]);
  const who = f.batch_members?.display_name || f.batches?.name || 'Tuition';
  const rem = Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0));
  document.getElementById('feeMgrModal')?.remove();
  const wrap = document.createElement('div');
  wrap.id = 'feeMgrModal';
  wrap.className = 'modal';
  wrap.onclick = e => { if (e.target === wrap) wrap.remove(); };
  wrap.innerHTML = `<div class="mbox" style="max-width:460px;width:94%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <div><h3 style="margin:0">✏️ Edit Bill &amp; Payments</h3><div class="muted" style="font-size:12px">${esc(who)} · ${esc(f.batches?.name || '')}</div></div>
      <button type="button" class="link" onclick="document.getElementById('feeMgrModal')?.remove()">✕</button>
    </div>

    <div class="card" style="margin:0 0 12px;background:var(--bg);padding:12px">
      <label>Billing Month / Label (e.g. 2026-12 or 2026-12 + 2027-01)</label>
      <input id="fmPeriod" value="${esc(f.billing_period || '')}" placeholder="2026-12">
      <div class="row">
        <div><label>Fee Amount (৳)</label><input id="fmDue" type="number" inputmode="numeric" value="${+f.amount_due || 0}"></div>
        <div><label>Discount (৳)</label><input id="fmDisc" type="number" inputmode="numeric" value="${+f.discount || 0}"></div>
      </div>
      <button type="button" class="btn sm full" onclick="saveFeeEdit('${f.id}')">💾 Save Bill Changes</button>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <b style="font-size:13.5px">💳 Recorded Payments (${pays.length}) · Paid: ${taka(f.amount_paid)}</b>
      <button type="button" class="btn sm ghost" onclick="document.getElementById('feeMgrModal')?.remove();receive('${f.id}',${rem > 0 ? rem : (+f.amount_due || 0)})">+ Add Payment</button>
    </div>
    <div style="max-height:200px;overflow:auto;margin-bottom:12px">
      ${pays.length ? pays.map(p => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px;background:var(--card)">
        <div style="min-width:0">
          <b style="color:var(--ok)">${taka(p.amount)}</b> <span class="muted" style="font-size:11.5px">· ${esc(p.method || 'cash')} · ${fmtDate(String(p.paid_at || '').slice(0, 10))}</span>
          ${p.trx_id ? `<div class="muted" style="font-size:11px">Ref: ${esc(p.trx_id)}</div>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex:0 0 auto">
          <button type="button" class="btn sm ghost" onclick="editPaymentAmt('${p.id}','${f.id}',${+p.amount || 0})">✏️</button>
          <button type="button" class="btn sm danger" onclick="undoPayment('${p.id}','${f.id}')">🗑️</button>
        </div>
      </div>`).join('') : '<div class="muted" style="font-size:12.5px;padding:8px 0">No payments recorded for this bill yet.</div>'}
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:10px">
      <button type="button" class="btn sm danger" onclick="deleteFeeBill('${f.id}')">🗑️ Delete Bill</button>
      <button type="button" class="btn sm ghost" onclick="document.getElementById('feeMgrModal')?.remove()">Close</button>
    </div>
  </div>`;
  document.body.appendChild(wrap);
}

async function saveFeeEdit(fid) {
  const period = val('fmPeriod') || feeMonth;
  const due = Math.max(0, Number(val('fmDue')) || 0);
  const disc = Math.max(0, Number(val('fmDisc')) || 0);
  const f = await q(sb.from('fees').select('amount_paid').eq('id', fid).single());
  const paid = Number(f?.amount_paid) || 0;
  const netDue = Math.max(0, due - disc);
  const status = (paid >= netDue && due > 0) ? 'paid' : (paid > 0 ? 'partial' : 'unpaid');
  await q(sb.from('fees').update({ billing_period: period, amount_due: due, discount: disc, status }).eq('id', fid));
  document.getElementById('feeMgrModal')?.remove();
  toast('✅ Bill updated!', 'ok');
  draw();
}

async function editPaymentAmt(payId, feeId, curAmt) {
  document.getElementById('feeMgrModal')?.remove();
  const r = await ask('Edit Recorded Payment Amount', [
    { name: 'a', type: 'number', label: 'Correct Amount (৳)', value: curAmt },
    { name: 'tx', label: 'Note / TrxID (optional)', placeholder: 'e.g., Adjusted to 3000' }
  ], 'Update Payment');
  if (!r || !(+r.a > 0)) return manageFeeModal(feeId);
  const upd = { amount: +r.a };
  if (r.tx) upd.trx_id = r.tx;
  await q(sb.from('fee_payments').update(upd).eq('id', payId));
  toast('✅ Payment amount updated!', 'ok');
  draw();
  manageFeeModal(feeId);
}

async function undoPayment(payId, feeId) {
  document.getElementById('feeMgrModal')?.remove();
  if (!await ask('Undo / Delete this payment?', [{ type: 'note', label: 'This removes the recorded payment and updates the bill Due automatically.' }], 'Delete Payment')) {
    return manageFeeModal(feeId);
  }
  await q(sb.from('fee_payments').delete().eq('id', payId));
  toast('↩️ Payment undone!', 'ok');
  draw();
  manageFeeModal(feeId);
}

async function deleteFeeBill(fid) {
  document.getElementById('feeMgrModal')?.remove();
  if (!await ask('Delete this monthly bill?', [{ type: 'note', label: 'Use this if the student is not studying this month. Any payments on this bill will also be removed.' }], 'Delete Bill')) {
    return manageFeeModal(fid);
  }
  await sb.from('fee_payments').delete().eq('fee_id', fid);
  await q(sb.from('fees').delete().eq('id', fid));
  toast('🗑️ Bill deleted!', 'ok');
  draw();
}

async function addCustomFeeModal() {
  const bs = await q(sb.from('batches').select('id,name,default_fee').eq('teacher_id', me.id).neq('status', 'archived').order('name'));
  if (!bs.length) return toast('Create a tuition or batch first', 'bad');
  const curYm = today().slice(0, 7);
  const mOpts = [];
  for (let d = 2; d >= -6; d--) {
    const ym = shiftMonth(curYm, d);
    mOpts.push([ym, `${monthLabel(ym)} (${ym})${d === 0 ? ' — This Month' : d === -1 ? ' — Last Month' : ''}`]);
  }
  const r = await ask('➕ Past Due / Custom / Advance Fee', [
    { type: 'note', label: 'Record a past month due, a different monthly amount (e.g. ৳3,000), or 2–3 months paid together.' },
    { name: 'bid', type: 'select', label: 'Tuition / Batch', options: bs.map(b => [b.id, `${b.name} (Default ৳${b.default_fee || 0})`]) },
    { name: 'ym', type: 'select', label: 'Which Month is this fee for?', options: mOpts, value: feeMonth },
    { name: 'customPer', label: 'Multi-Month Label (optional — leave blank for single month)', placeholder: 'e.g. 2026-11 + 2026-12' },
    { name: 'amt', type: 'number', label: 'Total Fee Amount (৳)', placeholder: 'e.g. 3000 or 5000' },
    { name: 'paid', type: 'number', label: 'Already Paid (৳ — put 0 if due)', value: '0' },
    { name: 'm', type: 'select', label: 'Payment Method (if paid)', options: [['cash', 'Cash'], ['bkash', 'bKash'], ['nagad', 'Nagad'], ['bank', 'Bank']] },
    { name: 'note', label: 'Note (optional)', placeholder: 'e.g. Paid Nov fee on 13 Dec' }
  ], 'Save Fee Record');
  if (!r || !r.bid || !(+r.amt > 0)) return;
  const period = (r.customPer || r.ym || feeMonth).trim();
  const ms = await q(sb.from('batch_members').select('id').eq('batch_id', r.bid).eq('status', 'active').limit(2));
  const memberId = ms.length === 1 ? ms[0].id : null;
  const inserted = await q(sb.from('fees').insert({
    teacher_id: me.id, batch_id: r.bid, member_id: memberId,
    billing_period: period, amount_due: +r.amt, due_date: addDays(7)
  }).select().single());
  if (inserted && +r.paid > 0) {
    await q(sb.from('fee_payments').insert({ fee_id: inserted.id, amount: +r.paid, method: r.m || 'cash', trx_id: r.note || null }));
  }
  toast('✅ Fee record saved for ' + period + '!', 'ok');
  draw();
}

async function backfillAllBatchesModal() {
  const curMonthStart = today().slice(0, 7) + '-01';
  const yest = addDays(-1);
  const defaultFrom = curMonthStart <= yest ? curMonthStart : yest;
  const r = await ask('⏪ Fill Earlier Classes (All Active Batches)', [
    { name: 'from', type: 'date', label: 'From Date', value: defaultFrom },
    { name: 'to', type: 'date', label: 'To Date', value: yest },
    { name: 'st', type: 'select', label: 'Mark Added Classes As', options: [['held', '✅ Held (Already Taken)'], ['scheduled', '📅 Upcoming (Mark Manually)']] }
  ], 'Fill All Batches');
  if (!r || !r.from || !r.to) return;
  if (r.from > r.to) return toast('From Date must be on or before To Date', 'bad');

  const [bs, scs, existing] = await Promise.all([
    q(sb.from('batches').select('id').eq('teacher_id', me.id).eq('status', 'active')),
    q(sb.from('schedules').select('*').eq('teacher_id', me.id).eq('is_active', true)),
    q(sb.from('class_sessions').select('batch_id,schedule_id,session_date,start_time').eq('teacher_id', me.id).gte('session_date', r.from).lte('session_date', r.to))
  ]);
  const activeBids = new Set(bs.map(b => b.id));
  const activeScs = scs.filter(s => activeBids.has(s.batch_id));
  if (!activeScs.length) return toast('Add weekly routines in your batches first!', 'bad');

  const existKey = new Set(existing.map(e => `${e.schedule_id || ''}|${e.session_date}`));
  const existDateTime = new Set(existing.map(e => `${e.batch_id}|${e.session_date}|${String(e.start_time || '').slice(0, 5)}`));
  const rows = [];
  let cur = r.from, guard = 0;
  while (cur <= r.to && guard++ < 95) {
    const dow = dowOf(cur);
    for (const s of activeScs) {
      if (Array.isArray(s.days_of_week) && s.days_of_week.includes(dow)) {
        const k1 = `${s.id}|${cur}`;
        const k2 = `${s.batch_id}|${cur}|${String(s.start_time || '').slice(0, 5)}`;
        if (!existKey.has(k1) && !existDateTime.has(k2)) {
          existKey.add(k1);
          existDateTime.add(k2);
          rows.push({
            schedule_id: s.id, batch_id: s.batch_id, teacher_id: me.id,
            subject_id: s.subject_id || null, session_date: cur,
            start_time: s.start_time, end_time: s.end_time || null,
            place: s.place || null, status: r.st === 'held' ? 'held' : 'scheduled'
          });
        }
      }
    }
    cur = addDaysIso(cur, 1);
  }
  if (!rows.length) return toast('All earlier routine classes are already filled!', 'ok');
  await q(sb.from('class_sessions').insert(rows));
  toast(`✅ ${rows.length} earlier class${rows.length === 1 ? '' : 'es'} filled across your batches!`, 'ok');
  draw();
}

async function pauseBatchMonthModal(bid) {
  const [mStart, mEnd] = monthBounds(today().slice(0, 7));
  const defaultFrom = today() >= mStart ? today() : mStart;
  const r = await ask('⏸️ Pause Tuition / Month Off', [
    { name: 'from', type: 'date', label: 'Off From Date', value: defaultFrom },
    { name: 'to', type: 'date', label: 'Off Until Date', value: mEnd },
    { name: 'rsn', label: 'Reason (optional)', value: 'Month Off / Student on break' },
    { name: 'delBill', type: 'select', label: 'Unpaid bill for that month?', options: [['yes', 'Remove unpaid (৳0 paid) bill for that month'], ['no', 'Keep bill as is']] }
  ], 'Pause & Cancel Classes');
  if (!r || !r.from || !r.to) return;
  if (r.from > r.to) return toast('From Date must be on or before To Date', 'bad');
  const { data: updated, error } = await sb.from('class_sessions')
    .update({ status: 'cancelled', reason: r.rsn || 'Paused / Month Off', changed_by: me.id })
    .eq('batch_id', bid)
    .eq('status', 'scheduled')
    .gte('session_date', r.from)
    .lte('session_date', r.to)
    .select('id');
  if (error) return toast(error.message, 'bad');
  let billMsg = '';
  if (r.delBill === 'yes') {
    const ym = r.from.slice(0, 7);
    const { data: delBills } = await sb.from('fees')
      .delete()
      .eq('batch_id', bid)
      .eq('billing_period', ym)
      .eq('amount_paid', 0)
      .select('id');
    if (delBills?.length) billMsg = ` · ${delBills.length} unpaid bill removed`;
  }
  toast(`⏸️ ${(updated || []).length} upcoming class(es) marked Off${billMsg}!`, 'ok');
  draw();
}

async function editFeeModal(fid, curAmt, curDisc) {
  const r = await ask('Edit Fee / Discount', [
    { name: 'a', type: 'number', label: 'Fee Amount (৳)', value: curAmt },
    { name: 'd', type: 'number', label: 'Discount (৳)', value: curDisc }
  ], 'Update Fee');
  if (!r) return;
  await q(sb.from('fees').update({ amount_due: +r.a || 0, discount: +r.d || 0 }).eq('id', fid));
  toast('Fee updated!', 'ok'); draw();
}
async function genFees(bid, period) {
  const n = await q(sb.rpc('generate_fees', { p_batch: bid, p_period: period }));
  if (Number(n) > 0) {
    toast(`✅ ${n} bill${Number(n) === 1 ? '' : 's'} created for ${monthLabel(period)}!`, 'ok');
    return draw();
  }
  const { data: ex } = await sb.from('fees').select('id').eq('batch_id', bid).eq('billing_period', period).limit(1);
  if (ex && ex.length) {
    toast(`Bills for ${monthLabel(period)} already exist`, 'ok');
    return draw();
  }
  const b = await q(sb.from('batches').select('id,name,default_fee,member_mode,member_count').eq('id', bid).single());
  const amt = b.member_mode === 'count_only'
    ? (Number(b.default_fee) || 0) * Math.max(1, Number(b.member_count) || 1)
    : (Number(b.default_fee) || 0);
  await q(sb.from('fees').insert({
    teacher_id: me.id, batch_id: bid, billing_period: period,
    amount_due: amt, due_date: addDays(7)
  }));
  toast(`✅ Bill created for ${monthLabel(period)} (${taka(amt)})!`, 'ok');
  draw();
}
async function receive(feeId, remaining) {
  const r = await ask('Record Fee Payment', [
    { name: 'a', type: 'number', label: 'Amount Received (৳)', value: remaining },
    { name: 'm', type: 'select', label: 'Payment Method', options: [['cash', 'Cash'], ['bkash', 'bKash'], ['nagad', 'Nagad'], ['bank', 'Bank']] },
    { name: 'tx', label: 'TrxID / Note (optional)', placeholder: 'e.g., BKS928371' }
  ], 'Confirm Payment');
  if (!r || !(+r.a > 0)) return;
  await q(sb.from('fee_payments').insert({ fee_id: feeId, amount: +r.a, method: r.m, trx_id: r.tx || null }));
  try {
    const fInfo = await sb.from('fees').select('billing_period,batches(name),batch_members(student_id)').eq('id', feeId).maybeSingle();
    const stuId = fInfo?.data?.batch_members?.student_id;
    if (stuId) {
      await sb.from('notifications').insert({
        user_id: stuId,
        title: `💳 Payment Recorded: ${taka(+r.a)}`,
        body: `${prof?.name || 'Your teacher'} recorded ${taka(+r.a)} (${r.m || 'cash'}) for ${fInfo.data.billing_period || 'tuition'} — ${fInfo.data.batches?.name || 'Tuition'}.`,
        type: 'fee',
        ref_id: feeId
      });
    }
  } catch (_) {}
  toast('Payment recorded!', 'ok'); draw();
}

async function sendFeeReminder(feeId) {
  const f = await q(sb.from('fees').select('*,batches(name),batch_members(student_id,display_name)').eq('id', feeId).single());
  const stuId = f?.batch_members?.student_id;
  if (!stuId) return toast('This student is offline (not linked to a Tuitly account yet)', 'bad');
  const due = Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0));
  if (due <= 0) return toast('This bill is already paid!', 'ok');
  await q(sb.from('notifications').insert({
    user_id: stuId,
    title: `🔔 Fee Reminder: ${taka(due)} Due`,
    body: `${prof?.name || 'Your teacher'} sent a reminder for ${f.billing_period || 'this month'} (${f.batches?.name || 'Tuition'}). Remaining due: ${taka(due)}.`,
    type: 'fee',
    ref_id: feeId
  }));
  toast('🔔 Fee reminder sent to ' + (f.batch_members?.display_name || 'student') + '!', 'ok');
}

/* ---------- student, schedule, fees, explore, chat, admin ---------- */
function shiftStuClassMonth(delta) { stuClassMonth = shiftMonth(stuClassMonth, delta); draw(); }
function setStuClassMonthToday() { stuClassMonth = today().slice(0, 7); draw(); }

async function studentHome() {
  const ms = await q(sb.from('batch_members').select('id,batches(id,name,location,profiles!teacher_id(name))').eq('student_id', me.id).eq('status', 'active'));
  const bids = ms.map(m => m.batches?.id).filter(Boolean), mids = ms.map(m => m.id);
  const flRows = await q(sb.from('follows').select('teacher_id').eq('student_id', me.id));
  const flIds = flRows.map(x => x.teacher_id);
  const [stuStart, stuEnd] = monthBounds(stuClassMonth);
  const [ss, stuMSess, fs, ns, flBatches] = await Promise.all([
    q(sb.from('class_sessions').select('*,batches(name),subjects(name_en)').in('batch_id', bids.length ? bids : NONE).gte('session_date', today()).lte('session_date', addDays(14)).order('session_date').order('start_time')),
    bids.length ? q(sb.from('class_sessions').select('id,batch_id,status,session_date').in('batch_id', bids).gte('session_date', stuStart).lte('session_date', stuEnd)) : Promise.resolve([]),
    q(sb.from('fees').select('*,batches(name)').in('member_id', mids.length ? mids : NONE).order('created_at', { ascending: false }).limit(12)),
    q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(8)),
    flIds.length ? q(sb.from('batches').select('*,profiles!teacher_id(name)').in('teacher_id', flIds).eq('visibility', 'public').neq('status', 'archived').order('created_at', { ascending: false }).limit(6)) : Promise.resolve([])
  ]);
  const stuHeldTot = stuMSess.filter(x => x.status === 'held').length;
  const stuOffTot = stuMSess.filter(x => x.status === 'cancelled').length;
  const stuPostpTot = stuMSess.filter(x => x.status === 'rescheduled').length;
  const stuMissedTot = stuMSess.filter(x => x.status === 'missed').length;
  const stuUpcTot = stuMSess.filter(x => x.status === 'scheduled').length;
  const stuPlan = stuHeldTot + stuUpcTot;
  const stuCompPct = stuPlan > 0 ? Math.round((stuHeldTot / stuPlan) * 100) : (stuHeldTot > 0 ? 100 : 0);
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const allTids = [...new Set([...fs.map(f => f.teacher_id), ...flBatches.map(b => b.teacher_id)].filter(Boolean))];
  const tPrivRows = allTids.length
    ? await sb.from('teacher_profiles').select('user_id,show_fee_public,show_fee_student').in('user_id', allTids).then(r => r.data || [])
    : [];
  const tPrivMap = Object.fromEntries(tPrivRows.map(x => [x.user_id, x]));
  const visibleFs = fs.filter(f => tPrivMap[f.teacher_id]?.show_fee_student === true);
  const slinks = await loadSessionLinks(ss);
  const hwExHtml = await renderStudentHwAndExams(sb, me, bids, mids, flagOn('homework_tracker'), flagOn('exam_marks'));
  const sDue = visibleFs.reduce((a, f) => a + rem(f), 0);
  const gStu = greetingLine(prof?.name);
  const todaySs = ss.filter(x => x.session_date === today());
  const nextCls = ss.find(x => x.status === 'scheduled');
  scheduleTodayClassAlarms(todaySs, flagOn('native_local_alarms'));

  shell(`
    <div class="pro-hero sched-hero">
      <div class="pro-hero-top">
        <div>
          <div style="font-size:11.5px;opacity:.85;font-weight:600">${esc(gStu.dateStr)}</div>
          <div style="font-size:20px;font-weight:800;margin-top:2px;letter-spacing:-.2px">${esc(gStu.greet)}</div>
        </div>
        <button class="btn sm" style="background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.24);color:#fff" onclick="go('explore')">🔍 ${getLang() === 'bn' ? 'টিচার খুঁজুন' : 'Find Teachers'}</button>
      </div>
      <div class="pro-hero-main">
        <div style="min-width:0;flex:1">
          ${nextCls ? `<div style="font-size:11.5px;opacity:.85;font-weight:600">⏰ ${getLang() === 'bn' ? 'পরবর্তী ক্লাস' : 'Next Class'}</div>
            <div style="font-size:18px;font-weight:800;margin-top:2px">${esc(nextCls.batches?.name || 'Class')}</div>
            <div class="pro-hero-sub">${fmtDate(nextCls.session_date)} · ${hmRange(nextCls.start_time, nextCls.end_time)}</div>`
            : `<div style="font-size:11.5px;opacity:.85;font-weight:600">📚 ${getLang() === 'bn' ? 'স্টুডেন্ট প্যানেল' : 'Student Dashboard'}</div>
            <div style="font-size:18px;font-weight:800;margin-top:2px">${ms.length ? `${ms.length} Active Batch${ms.length === 1 ? '' : 'es'}` : 'Ready to Start Learning'}</div>
            <div class="pro-hero-sub">${ms.length ? 'No upcoming scheduled classes in next 14 days' : 'Join a batch with invite code or explore teachers'}</div>`}
        </div>
        ${ms.length ? renderProRing(stuCompPct, monthLabel(stuClassMonth).split(' ')[0], '#34D399') : ''}
      </div>
      <div class="pro-hero-kpis">
        <div class="pro-kpi" onclick="document.getElementById('stuClassSum')?.scrollIntoView({behavior:'smooth'})">
          <div class="pro-kpi-lbl">${getLang() === 'bn' ? 'ক্লাস হয়েছে' : 'Classes Held'}</div>
          <div class="pro-kpi-val" style="color:#6EE7B7">${stuHeldTot}</div>
          <div class="pro-kpi-sub">${esc(monthLabel(stuClassMonth))}</div>
        </div>
        <div class="pro-kpi" onclick="document.getElementById('myBatches')?.scrollIntoView({behavior:'smooth'})">
          <div class="pro-kpi-lbl">${getLang() === 'bn' ? 'আমার ব্যাচ' : 'My Batches'}</div>
          <div class="pro-kpi-val" style="color:#93C5FD">${ms.length}</div>
          <div class="pro-kpi-sub">Active enrolled</div>
        </div>
        ${visibleFs.length
          ? `<div class="pro-kpi" onclick="document.getElementById('myFees')?.scrollIntoView({behavior:'smooth'})">
              <div class="pro-kpi-lbl">${getLang() === 'bn' ? 'বাকি ফি' : 'Fees Due'}</div>
              <div class="pro-kpi-val" style="color:${sDue > 0 ? '#FCA5A5' : '#6EE7B7'}">${taka(sDue)}</div>
              <div class="pro-kpi-sub">${sDue > 0 ? 'Pending' : 'All clear ✓'}</div>
            </div>`
          : `<div class="pro-kpi" onclick="document.getElementById('stuClassSum')?.scrollIntoView({behavior:'smooth'})">
              <div class="pro-kpi-lbl">${getLang() === 'bn' ? 'আগামী ক্লাস' : 'Upcoming'}</div>
              <div class="pro-kpi-val" style="color:#FDE68A">${stuUpcTot}</div>
              <div class="pro-kpi-sub">${stuOffTot} off this month</div>
            </div>`}
      </div>
    </div>

    ${flagOn('today_dashboard') && todaySs.length ? renderTodayHero(todaySs, false) : ''}

    ${ms.length ? `<div class="card" id="stuClassSum" style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <b style="font-size:15px">📊 ${esc(monthLabel(stuClassMonth))} — ${getLang() === 'bn' ? 'আমার ক্লাস সারাংশ' : 'My Class Summary'}</b>
          ${renderStatPills({ held: stuHeldTot, off: stuOffTot, postp: stuPostpTot, missed: stuMissedTot, upc: stuUpcTot })}
        </div>
        <div class="pill-tabs">
          <button type="button" onclick="shiftStuClassMonth(-1)">◀</button>
          <button type="button" class="on" onclick="setStuClassMonthToday()">${getLang() === 'bn' ? 'এই মাস' : 'This Month'}</button>
          <button type="button" onclick="shiftStuClassMonth(1)">▶</button>
        </div>
      </div>
      <div class="grid2" style="gap:9px">${ms.map(m => {
        const bid = m.batches?.id;
        const bsess = stuMSess.filter(x => x.batch_id === bid);
        const h = bsess.filter(x => x.status === 'held').length;
        const o = bsess.filter(x => x.status === 'cancelled').length;
        const p = bsess.filter(x => x.status === 'rescheduled').length;
        const mi = bsess.filter(x => x.status === 'missed').length;
        const u = bsess.filter(x => x.status === 'scheduled').length;
        return `<div class="sum-card ${h > 0 ? 'is-paid' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <b style="font-size:13.5px;color:var(--g)">${esc(m.batches?.name || 'Tuition')}</b>
            <span class="muted" style="font-size:11px">${h}/${Math.max(h + u, h)} held</span>
          </div>
          ${renderClassBar(h, o, mi, p, u, h + u + o + mi + p)}
          ${renderStatPills({ held: h, off: o, postp: p, missed: mi, upc: u })}
        </div>`;
      }).join('')}</div>
    </div>` : ''}

    ${!isGuideDismissed('s_home') ? `<div id="guide_s_home" class="card" style="margin-bottom:12px;background:var(--g-soft);border-color:var(--line);padding:10px 13px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <b style="font-size:13px;color:var(--g)">💡 ${getLang() === 'bn' ? 'সহজ গাইড (স্টুডেন্টদের জন্য)' : 'Quick Student Guide'}</b>
        <button type="button" class="link" style="font-size:12px;padding:0" onclick="dismissQuickGuide('s_home')">✕ Hide</button>
      </div>
      <div class="muted" style="font-size:12px;margin-top:4px;line-height:1.5">
        • <b>🎟️ Invite Code</b>: টিচারের দেওয়া ৮ অক্ষরের কোড দিয়ে সহজেই ব্যাচে জয়েন করো।<br>
        • <b>📊 My Class Summary</b>: মাসে কয়দিন ক্লাস হলো বা অফ ছিল সব এখানে অটো দেখাবে।<br>
        • <b>💬 Batch Chat</b>: নোটস, PDF, ছবি ও ক্লাসের সব আপডেট ব্যাচ চ্যাটে পাবে।
      </div>
    </div>` : ''}
    <div class="card" style="margin-bottom:14px"><label style="margin-top:0">🎟️ ${getLang() === 'bn' ? 'টিচারের দেওয়া ইনভাইট কোড আছে?' : 'Have an Invite Code from your teacher?'}</label>
      <div class="row"><input id="ic" placeholder="Enter 8-char code" style="margin:0"><button class="btn" style="flex:0 0 115px" onclick="joinCode()">Join Batch</button></div>
    </div>

    ${hwExHtml}

    ${flBatches.length ? `<h3>⭐ New Batches From Teachers You Follow</h3>
    <div class="grid2" style="margin-bottom:14px">${flBatches.map(b => `<div class="card" style="margin:0;border-color:var(--gold);background:var(--gold-soft)">
      <div class="badges"><b>${esc(b.name)}</b>${b.level ? tag(b.level) : ''}${tag('Following', 'public')}</div>
      <div class="muted" style="margin-top:4px">By <b style="color:var(--g);cursor:pointer" onclick="go('teacherProfile',{id:'${b.teacher_id}'})">${esc(b.profiles?.name || 'Teacher')}</b> · ${tPrivMap[b.teacher_id]?.show_fee_public && b.default_fee > 0 ? taka(b.default_fee) : 'Contact for fee'} ${b.location ? '· 📍 ' + esc(b.location) : ''}</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" onclick="requestJoin('${b.id}','${b.teacher_id}','enroll')">Request to Join</button><button class="btn sm gold" onclick="requestJoin('${b.id}','${b.teacher_id}','demo')">Free Demo</button><button class="btn sm ghost" onclick="go('teacherProfile',{id:'${b.teacher_id}'})">View Teacher</button></div>
    </div>`).join('')}</div>` : ''}

    <h3 id="myBatches">${getLang() === 'bn' ? 'আমার ব্যাচ' : 'My Batches'}</h3>
    <div class="grid2" style="margin-bottom:14px">${ms.map(m => `<div class="sum-card is-paid">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div>
          <b style="font-size:14.5px;color:var(--g)">${esc(m.batches?.name)}</b>
          <div class="muted" style="font-size:12px;margin-top:3px">👨‍🏫 ${esc(m.batches?.profiles?.name || 'Teacher')} ${m.batches?.location ? '· 📍 ' + esc(m.batches?.location) : ''}</div>
        </div>
        ${tag('Active', 'public')}
      </div>
      <div class="sum-foot">
        <button class="btn sm ghost" onclick="openBatchChat('${m.batches?.id}')">💬 Batch Chat</button>
        <button class="btn sm danger" onclick="studentLeaveBatch('${m.id}',${jsq(m.batches?.name || 'this batch')})">Leave</button>
      </div>
    </div>`).join('') || emptyState('📚', 'Not in any batch yet', 'Enter an invite code above or browse verified teachers in Explore.')}</div>

    <h3>${getLang() === 'bn' ? 'আগামী ১৪ দিনের ক্লাস' : 'Upcoming Classes (14 Days)'}</h3>
    <div class="grid2" style="margin-bottom:14px">${ss.map(s => sessionCard(s, { links: slinks, batchName: s.batches?.name })).join('') || emptyState('📅', 'No upcoming classes', 'Scheduled classes from your enrolled batches will appear here.')}</div>

    ${visibleFs.length ? `<h3 id="myFees">${getLang() === 'bn' ? 'আমার ফি' : 'My Fees'}</h3>
    <div class="grid2" style="margin-bottom:14px">${visibleFs.map(f => {
      const r = rem(f);
      return `<div class="sum-card ${r <= 0 ? 'is-paid' : 'is-due'}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <b>${esc(f.batches?.name)}</b>
          ${tag(r <= 0 ? 'Paid ✓' : f.status, r <= 0 ? 'public' : 'bad')}
        </div>
        <div class="muted" style="margin-top:5px;font-size:12.5px">${esc(f.billing_period)} · ${r > 0 ? `<b style="color:var(--bad)">${taka(r)} due</b>` : `<b style="color:var(--ok)">Paid ${taka(f.amount_paid)}</b>`}</div>
        ${flagOn('fee_receipt') && (+f.amount_paid > 0) ? `<div class="sum-foot"><span></span><button class="btn sm ghost" onclick="onOpenReceipt('${f.id}')">🧾 Receipt</button></div>` : ''}
      </div>`;
    }).join('')}</div>` : ''}

    ${ns.length ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px"><h3 style="margin:0">🔔 Recent Alerts</h3><button class="link" onclick="openNotifs()">View All →</button></div><div class="grid2" style="margin-top:8px">${ns.slice(0, 4).map(n => `<div class="card" style="margin:0"><b>${esc(n.title)}</b><div class="muted" style="font-size:12.5px;margin-top:2px">${esc(n.body)}</div></div>`).join('')}</div>` : ''}
  `);
}
async function joinCode() { if (!val('ic')) return; await q(sb.rpc('redeem_invite', { p_code: val('ic') })); toast('Joined batch!', 'ok'); draw(); }
async function studentLeaveBatch(memberId, bname) {
  const r = await ask('Leave ' + bname + '?', [
    { type: 'note', label: 'Your past fee and class records will stay saved safely. Your teacher will be notified.' },
    { name: 'rs', label: 'Reason (optional)', placeholder: 'e.g., Schedule clash / Course finished' }
  ], 'Leave Batch');
  if (!r) return;
  const { error } = await sb.rpc('leave_batch', { p_member_id: memberId, p_reason: r.rs || null });
  if (error) return toast('Run Tuitly_V8_Patch.sql in Supabase first: ' + error.message, 'bad');
  toast('You left ' + bname, 'ok');
  draw();
}


function renderProRing(pct, subLabel, strokeColor = '#34D399') {
  const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const r = 29, c = 2 * Math.PI * r;
  const off = c - (p / 100) * c;
  return `<div class="pro-ring" title="${p}% ${esc(subLabel)}">
    <svg viewBox="0 0 72 72">
      <circle cx="36" cy="36" r="${r}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="6"/>
      <circle cx="36" cy="36" r="${r}" fill="none" stroke="${strokeColor}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
    </svg>
    <div class="pro-ring-txt"><b>${p}%</b><span>${esc(subLabel)}</span></div>
  </div>`;
}

function renderClassBar(held, off, missed, postp, upc, target) {
  const total = Math.max(Number(target) || 0, held + off + missed + postp + upc, 1);
  const wOk = Math.min(100, (held / total) * 100);
  const wBad = Math.min(100 - wOk, ((off + missed) / total) * 100);
  const wWarn = Math.min(100 - wOk - wBad, (postp / total) * 100);
  return `<div class="prog-track" title="Held: ${held} / ${total}">
    ${wOk > 0 ? `<div class="prog-seg ok" style="width:${wOk.toFixed(1)}%"></div>` : ''}
    ${wWarn > 0 ? `<div class="prog-seg warn" style="width:${wWarn.toFixed(1)}%"></div>` : ''}
    ${wBad > 0 ? `<div class="prog-seg bad" style="width:${wBad.toFixed(1)}%"></div>` : ''}
  </div>`;
}

function renderStatPills({ held = 0, off = 0, postp = 0, missed = 0, upc = 0 }) {
  return `<div class="stat-pills">
    <span class="stat-pill ok">✅ ${held} Held</span>
    <span class="stat-pill ${off ? 'bad' : ''}">🚫 ${off} Off</span>
    ${postp ? `<span class="stat-pill warn">🔄 ${postp} Postp</span>` : ''}
    ${missed ? `<span class="stat-pill bad">⚠️ ${missed} Missed</span>` : ''}
    <span class="stat-pill info">📅 ${upc} Upc</span>
  </div>`;
}

function setFeeSumFilter(f) { feeSumFilter = f; draw(); }

async function copyMonthlySummaryReport(kind = 'fee') {
  const txt = kind === 'sched' ? lastSchedSumReport : lastFeeReport;
  if (!txt) return toast('Nothing to copy yet', 'bad');
  try {
    await navigator.clipboard.writeText(txt);
    toast('📋 Monthly report copied! Paste in WhatsApp or Notes.', 'ok');
  } catch (_) {
    toast('Could not access clipboard', 'bad');
  }
}

async function scheduleView() {
  const todayIso = today();
  const tomorrowIso = addDays(1);
  const weekEndIso = addDays(7);
  const [mStart, mEnd] = monthBounds(schedSummaryMonth);
  const mine = await q(sb.from('batches').select('id,name,type,fee_type,classes_per_cycle').eq('teacher_id', me.id).neq('status', 'archived').order('name'));
  for (const x of mine) if (!ensuredBatches.has(x.id)) { ensuredBatches.add(x.id); await sb.rpc('ensure_sessions', { p_batch: x.id, p_days: 30 }); }
  const [ss, late, mSess] = await Promise.all([
    q(sb.from('class_sessions').select('*,batches(name),subjects(name_en)').eq('teacher_id', me.id).gte('session_date', todayIso).lte('session_date', addDays(14)).order('session_date').order('start_time')),
    q(sb.from('class_sessions').select('*,batches(name),subjects(name_en)').eq('teacher_id', me.id).eq('status', 'scheduled').lt('session_date', todayIso).order('session_date').limit(20)),
    q(sb.from('class_sessions').select('id,batch_id,status,session_date').eq('teacher_id', me.id).gte('session_date', mStart).lte('session_date', mEnd))
  ]);
  const links = await loadSessionLinks([...ss, ...late]);
  const card = s => sessionCard(s, { links, canAct: true, batchName: s.batches?.name });
  const todayCnt = ss.filter(s => s.session_date === todayIso).length;
  const tomCnt = ss.filter(s => s.session_date === tomorrowIso).length;

  const schedSumRows = mine.map(b => {
    const bs = mSess.filter(s => s.batch_id === b.id);
    const held = bs.filter(s => s.status === 'held').length;
    const off = bs.filter(s => s.status === 'cancelled').length;
    const postp = bs.filter(s => s.status === 'rescheduled').length;
    const missed = bs.filter(s => s.status === 'missed').length;
    const upc = bs.filter(s => s.status === 'scheduled').length;
    const target = b.fee_type === 'cycle_12' ? (Number(b.classes_per_cycle) || 12) : Math.max(held + upc + off + missed + postp, 0);
    return { b, held, off, postp, missed, upc, target };
  });
  const totHeld = schedSumRows.reduce((a, x) => a + x.held, 0);
  const totOff = schedSumRows.reduce((a, x) => a + x.off, 0);
  const totPostp = schedSumRows.reduce((a, x) => a + x.postp, 0);
  const totMissed = schedSumRows.reduce((a, x) => a + x.missed, 0);
  const totUpc = schedSumRows.reduce((a, x) => a + x.upc, 0);
  const totActivePlan = totHeld + totUpc;
  const compPct = totActivePlan > 0 ? Math.round((totHeld / totActivePlan) * 100) : (totHeld > 0 ? 100 : 0);
  const sStat = feeMonthStatus(schedSummaryMonth);

  lastSchedSumReport = [
    `📊 Tuitly Class Summary — ${monthLabel(schedSummaryMonth)}`,
    `✅ Held: ${totHeld} | 🚫 Off: ${totOff} | 🔄 Postponed: ${totPostp} | ⚠️ Missed: ${totMissed} | 📅 Upcoming: ${totUpc}`,
    '',
    ...schedSumRows.map(x => `• ${x.b.name}: ${x.held} Held, ${x.off} Off${x.postp ? `, ${x.postp} Postp` : ''}${x.missed ? `, ${x.missed} Missed` : ''}, ${x.upc} Upcoming`)
  ].join('\n');

  shell(`<div class="page-head">
    <div><h2>${getLang() === 'bn' ? 'ক্লাস শিডিউল' : 'Schedule'}</h2></div>
    <div class="badges">
      ${mine.length ? `<button class="btn sm" onclick="quickExtraClassModal()">➕ Extra Class</button>` : ''}
      ${mine.length ? `<button class="btn sm ghost" onclick="backfillAllBatchesModal()">⏪ Past Classes</button>` : ''}
      ${flagOn('holiday_calendar') ? `<button class="btn sm ghost" onclick="onOpenHoliday()">🎉 Holiday / Off</button>` : ''}
    </div>
  </div>
  ${late.length ? `<div class="banner" style="margin-bottom:14px"><div><b>⏰ ${late.length} Past Class${late.length === 1 ? '' : 'es'} Need Status Update</b><div class="muted">Mark them Held, Missed, or Postponed to keep your summary accurate.</div></div></div><div class="grid2" style="margin-bottom:16px">${late.map(card).join('')}</div>` : ''}
  ${mine.length ? `<div class="pro-hero sched-hero">
    <div class="pro-hero-top">
      <div class="month-pill">
        <button type="button" onclick="shiftSchedSummaryMonth(-1)">◀</button>
        <b>${esc(monthLabel(schedSummaryMonth))}</b>
        <button type="button" onclick="shiftSchedSummaryMonth(1)">▶</button>
        <button type="button" onclick="setSchedSummaryMonthToday()" style="font-size:11px;opacity:.9">${getLang() === 'bn' ? 'এই মাস' : 'Today'}</button>
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <span class="hero-badge">${esc(sStat.text)}</span>
        <button type="button" class="btn sm" style="background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.24);color:#fff" onclick="copyMonthlySummaryReport('sched')">📋 Copy Report</button>
      </div>
    </div>
    <div class="pro-hero-main">
      <div>
        <div style="font-size:12px;opacity:.85;font-weight:600">📊 ${getLang() === 'bn' ? 'মাসিক ক্লাস সারাংশ' : 'Monthly Class Overview'}</div>
        <div class="pro-hero-amt">${totHeld} <span style="font-size:15px;font-weight:600;opacity:.85">${getLang() === 'bn' ? 'টি ক্লাস হয়েছে' : 'Classes Held'}</span></div>
        <div class="pro-hero-sub">${mine.length} active tuition/batch · ${totUpc} upcoming this month</div>
      </div>
      ${renderProRing(compPct, 'Done', '#34D399')}
    </div>
    <div class="pro-hero-kpis">
      <div class="pro-kpi"><div class="pro-kpi-lbl">✅ Held</div><div class="pro-kpi-val" style="color:#6EE7B7">${totHeld}</div><div class="pro-kpi-sub">Completed</div></div>
      <div class="pro-kpi"><div class="pro-kpi-lbl">📅 Upcoming</div><div class="pro-kpi-val" style="color:#93C5FD">${totUpc}</div><div class="pro-kpi-sub">Scheduled left</div></div>
      <div class="pro-kpi"><div class="pro-kpi-lbl">🚫 Off / Missed</div><div class="pro-kpi-val" style="color:#FCA5A5">${totOff + totMissed}</div><div class="pro-kpi-sub">${totPostp} postponed</div></div>
    </div>
  </div>
  ${!isGuideDismissed('t_sched') ? `<div id="guide_t_sched" class="card" style="margin-bottom:12px;background:var(--g-soft);border-color:var(--line);padding:10px 13px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <b style="font-size:13px;color:var(--g)">💡 ${getLang() === 'bn' ? 'সহজ গাইড (নতুন টিচারদের জন্য)' : 'Quick Tips'}</b>
      <button type="button" class="link" style="font-size:12px;padding:0" onclick="dismissQuickGuide('t_sched')">✕ Hide</button>
    </div>
    <div class="muted" style="font-size:12px;margin-top:4px;line-height:1.5">
      • <b>➕ Extra Class</b>: রুটিনের বাইরে যেকোনো দিন পড়ালে এখান থেকে রেকর্ড করো।<br>
      • <b>⏸️ Pause</b>: কোনো স্টুডেন্ট এই মাস না পড়লে Pause দাও (ক্লাস ও বিল অটো অফ হবে)।<br>
      • <b>⏪ Past Classes</b>: অ্যাপ শুরুর আগের ক্লাসগুলো এক ক্লিকে যোগ করো।
    </div>
  </div>` : ''}
  <div class="grid2" style="gap:10px;margin-bottom:16px">
    ${schedSumRows.map(x => `<div class="sum-card ${x.held > 0 ? 'is-paid' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div style="min-width:0;cursor:pointer" onclick="go('batch',{id:'${x.b.id}',tab:'classes'})">
          <b style="font-size:14px;color:var(--g)">${esc(x.b.name)}</b>
          <div class="muted" style="font-size:11px">${x.b.type === 'single' ? 'Single Tuition' : 'Group Batch'} · ${x.held}/${x.target || (x.held + x.upc)} classes</div>
        </div>
        <div style="display:flex;gap:4px;flex:0 0 auto">
          <button type="button" class="btn sm ghost" onclick="pauseBatchMonthModal('${x.b.id}')" title="Pause / Month Off">⏸️</button>
          <button type="button" class="btn sm ghost" onclick="go('batch',{id:'${x.b.id}',tab:'classes'})">Classes →</button>
        </div>
      </div>
      ${renderClassBar(x.held, x.off, x.missed, x.postp, x.upc, x.target)}
      ${renderStatPills(x)}
    </div>`).join('')}
  </div>` : ''}
  <div class="tabs" style="margin-bottom:12px">
    <button type="button" class="${schedFilter === 'all' ? 'on' : ''}" onclick="setSchedFilter('all')">All 14 Days (${ss.length})</button>
    <button type="button" class="${schedFilter === 'today' ? 'on' : ''}" onclick="setSchedFilter('today')">Today (${todayCnt})</button>
    <button type="button" class="${schedFilter === 'tomorrow' ? 'on' : ''}" onclick="setSchedFilter('tomorrow')">Tomorrow (${tomCnt})</button>
    <button type="button" class="${schedFilter === 'week' ? 'on' : ''}" onclick="setSchedFilter('week')">This Week</button>
  </div>
  ${renderScheduleGrouped({ ss, todayIso, tomorrowIso, weekEndIso, filter: schedFilter, cardFn: card })}`);
}
function setSchedFilter(f) { schedFilter = f; draw(); }
function shiftSchedSummaryMonth(delta) { schedSummaryMonth = shiftMonth(schedSummaryMonth, delta); draw(); }
function setSchedSummaryMonthToday() { schedSummaryMonth = today().slice(0, 7); draw(); }
function setBatchQ(v) {
  batchQ = v;
  draw();
  setTimeout(() => { const inp = document.getElementById('batchSearchInp'); if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); } }, 0);
}

function feeMonthStatus(ym) {
  const curYm = today().slice(0, 7);
  const [y, m] = ym.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  if (ym < curYm) return { text: getLang() === 'bn' ? '✓ মাস শেষ' : '✓ Month Ended', cls: 'public' };
  if (ym > curYm) return { text: getLang() === 'bn' ? 'আগামী মাস' : 'Upcoming Month', cls: 'warn' };
  const curDay = Number(today().slice(8, 10));
  const left = Math.max(0, lastDay - curDay);
  return {
    text: getLang() === 'bn'
      ? `দিন ${curDay}/${lastDay} · ${left} দিন বাকি`
      : `Day ${curDay}/${lastDay} · ${left}d left`,
    cls: 'nearby'
  };
}

function shiftFeeMonth(delta) {
  feeMonth = shiftMonth(feeMonth, delta);
  feeScope = 'month';
  draw();
}
function setFeeMonthToday() {
  feeMonth = today().slice(0, 7);
  feeScope = 'month';
  draw();
}
function setFeeScope(sc) {
  feeScope = sc;
  draw();
}
async function generateAllMonthFees(ym) {
  const [mStart, mEnd] = monthBounds(ym);
  const [bs, mSess] = await Promise.all([
    q(sb.from('batches').select('id,name,type,member_mode,default_fee,member_count').eq('teacher_id', me.id).eq('status', 'active')),
    q(sb.from('class_sessions').select('batch_id,status').eq('teacher_id', me.id).gte('session_date', mStart).lte('session_date', mEnd))
  ]);
  if (!bs.length) return toast('No active tuitions or batches found', 'bad');
  let created = 0, skippedOff = 0;
  for (const b of bs) {
    const bSess = mSess.filter(s => s.batch_id === b.id);
    const isOff = bSess.some(s => s.status === 'cancelled') && !bSess.some(s => s.status === 'held' || s.status === 'scheduled');
    if (isOff) { skippedOff++; continue; }
    try {
      const n = await sb.rpc('generate_fees', { p_batch: b.id, p_period: ym });
      if (!n.error && Number(n.data) > 0) created += Number(n.data);
      else if (!n.error && Number(n.data) === 0 && b.type === 'single' && b.member_mode !== 'count_only') {
        // Fallback if a single tuition has no active member row yet
        const { data: ex } = await sb.from('fees').select('id').eq('batch_id', b.id).eq('billing_period', ym).limit(1);
        if (!ex || !ex.length) {
          const { error: insErr } = await sb.from('fees').insert({
            teacher_id: me.id, batch_id: b.id, billing_period: ym,
            amount_due: Number(b.default_fee) || 0, due_date: addDays(7)
          });
          if (!insErr) created += 1;
        }
      }
    } catch (_) {}
  }
  toast(created ? `✅ ${created} bill(s) generated for ${monthLabel(ym)}${skippedOff ? ` (${skippedOff} month-off skipped)` : ''}!` : (skippedOff ? `All active bills exist (${skippedOff} month-off skipped)` : `All bills for ${monthLabel(ym)} already exist`), 'ok');
  draw();
}

async function feesView() {
  const [mStart, mEnd] = monthBounds(feeMonth);
  const [fsAll, bs, bms, mSess, exps] = await Promise.all([
    q(sb.from('fees').select('*,batches(name,type,fee_type),batch_members(display_name,phone,student_id)').eq('teacher_id', me.id).order('created_at', { ascending: false }).limit(400)),
    q(sb.from('batches').select('*').eq('teacher_id', me.id).neq('status', 'archived').order('created_at', { ascending: false })),
    q(sb.from('batch_members').select('id,batch_id,fee_amount,display_name,status').eq('status', 'active')),
    q(sb.from('class_sessions').select('id,batch_id,status,session_date').eq('teacher_id', me.id).gte('session_date', mStart).lte('session_date', mEnd)),
    flagOn('expense_tracker') ? sb.from('teacher_expenses').select('*').eq('teacher_id', me.id).order('expense_date', { ascending: false }).limit(50).then(r => r.data || []) : Promise.resolve([])
  ]);

  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const fsMonth = fsAll.filter(f => String(f.billing_period || '').startsWith(feeMonth));
  const fs = feeScope === 'month' ? fsMonth : fsAll;

  const batchSummaries = bs.map(b => {
    const activeMs = bms.filter(m => m.batch_id === b.id);
    let expected = 0;
    if (b.member_mode === 'count_only') {
      expected = (Number(b.default_fee) || 0) * Math.max(1, Number(b.member_count) || 1);
    } else if (activeMs.length > 0) {
      expected = activeMs.reduce((s, m) => s + (Number(m.fee_amount) || Number(b.default_fee) || 0), 0);
    } else {
      expected = Number(b.default_fee) || 0;
    }
    const bFees = fsMonth.filter(f => f.batch_id === b.id);
    const billed = bFees.reduce((s, f) => s + Math.max(0, +f.amount_due - +f.discount), 0);
    const paidAmt = bFees.reduce((s, f) => s + (+f.amount_paid || 0), 0);
    const dueAmt = bFees.length ? bFees.reduce((s, f) => s + rem(f), 0) : expected;
    const targetAmt = bFees.length ? billed : expected;

    const bSess = mSess.filter(s => s.batch_id === b.id);
    const held = bSess.filter(s => s.status === 'held').length;
    const off = bSess.filter(s => s.status === 'cancelled').length;
    const postp = bSess.filter(s => s.status === 'rescheduled').length;
    const missed = bSess.filter(s => s.status === 'missed').length;
    const upc = bSess.filter(s => s.status === 'scheduled').length;
    const targetCls = b.fee_type === 'cycle_12' ? (Number(b.classes_per_cycle) || 12) : Math.max(held + upc + off + missed + postp, 0);
    const isMonthOff = (off > 0 && held === 0 && upc === 0 && paidAmt === 0);
    const effExpected = isMonthOff ? 0 : targetAmt;
    const effDue = isMonthOff ? 0 : dueAmt;

    const singleFee = bFees.length === 1 ? bFees[0] : null;
    const singleOpenFee = singleFee && rem(singleFee) > 0 ? singleFee : null;
    const singlePaidFee = singleFee && rem(singleFee) <= 0 ? singleFee : null;
    return { b, expected: effExpected, paidAmt, dueAmt: effDue, billedCount: bFees.length, isMonthOff, held, off, postp, missed, upc, targetCls, singleFee, singleOpenFee, singlePaidFee };
  });

  const totalExpectedMonth = batchSummaries.reduce((a, x) => a + x.expected, 0);
  const totalHeldMonth = batchSummaries.reduce((a, x) => a + x.held, 0);
  const totalOffMonth = batchSummaries.reduce((a, x) => a + x.off, 0);
  const totalPostpMonth = batchSummaries.reduce((a, x) => a + x.postp, 0);
  const totalMissedMonth = batchSummaries.reduce((a, x) => a + x.missed, 0);
  const totalUpcMonth = batchSummaries.reduce((a, x) => a + x.upc, 0);
  const unbilledBatches = batchSummaries.filter(x => x.billedCount === 0 && !x.isMonthOff).length;

  const open = fs.filter(f => f.status !== 'paid');
  const paid = fs.filter(f => f.status === 'paid');
  const totalCol = fs.reduce((a, f) => a + (+f.amount_paid || 0), 0);
  const totalDue = feeScope === 'month'
    ? batchSummaries.reduce((a, x) => a + x.dueAmt, 0)
    : open.reduce((a, f) => a + rem(f), 0);
  const totalExp = exps.reduce((a, e) => a + (+e.amount || 0), 0);
  const denom = feeScope === 'month' ? totalExpectedMonth : (totalCol + totalDue);
  const colPct = denom > 0 ? Math.min(100, Math.round((totalCol / denom) * 100)) : 0;

  const batchOpts = [...new Map(bs.map(b => [b.id, b.name])).entries()];
  const mStat = feeMonthStatus(feeMonth);
  feeLedgerCache = { fs, openCount: open.length, paidCount: paid.length, allCount: fs.length };

  const dueBatches = batchSummaries.filter(x => x.dueAmt > 0);
  const paidBatches = batchSummaries.filter(x => x.billedCount > 0 && x.dueAmt <= 0);
  const shownSummaries = feeSumFilter === 'due' ? dueBatches : (feeSumFilter === 'paid' ? paidBatches : batchSummaries);

  lastFeeReport = [
    `💰 Tuitly Monthly Summary — ${monthLabel(feeMonth)}`,
    `Expected: ${taka(totalExpectedMonth)} | Collected: ${taka(totalCol)} (${colPct}%) | Due: ${taka(totalDue)}`,
    `Classes: ✅ ${totalHeldMonth} Held · 🚫 ${totalOffMonth} Off · 🔄 ${totalPostpMonth} Postp · ⚠️ ${totalMissedMonth} Missed · 📅 ${totalUpcMonth} Upc`,
    '',
    ...batchSummaries.map(x => `• ${x.b.name}: Paid ${taka(x.paidAmt)} / ${taka(x.expected)}${x.dueAmt > 0 ? ` (Due ${taka(x.dueAmt)})` : ' (Paid ✓)'} — ${x.held} Held, ${x.off} Off`)
  ].join('\n');

  shell(`<div class="page-head">
    <div>
      <h2>${getLang() === 'bn' ? 'ফি ও মাসিক হিসাব' : 'Fees &amp; Monthly Summary'}</h2>
    </div>
    <div class="badges">
      <button class="btn sm" onclick="addCustomFeeModal()">➕ Past / Custom Fee</button>
      <button class="btn sm ghost" onclick="copyMonthlySummaryReport('fee')">📋 Copy Report</button>
    </div>
  </div>

  <div class="pro-hero">
    <div class="pro-hero-top">
      <div class="month-pill">
        <button type="button" onclick="shiftFeeMonth(-1)">◀</button>
        <b>${esc(monthLabel(feeMonth))}</b>
        <button type="button" onclick="shiftFeeMonth(1)">▶</button>
        <button type="button" onclick="setFeeMonthToday()" style="font-size:11px;opacity:.9">${getLang() === 'bn' ? 'এই মাস' : 'Today'}</button>
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <span class="hero-badge">${esc(mStat.text)}</span>
        <button type="button" class="btn sm" style="background:${feeScope === 'month' ? '#fff' : 'rgba(255,255,255,.14)'};color:${feeScope === 'month' ? '#1B4332' : '#fff'};border:0" onclick="setFeeScope('month')">${esc(monthLabel(feeMonth))}</button>
        <button type="button" class="btn sm" style="background:${feeScope === 'all' ? '#fff' : 'rgba(255,255,255,.14)'};color:${feeScope === 'all' ? '#1B4332' : '#fff'};border:0" onclick="setFeeScope('all')">${getLang() === 'bn' ? 'সব মাস' : 'All Months'}</button>
      </div>
    </div>
    <div class="pro-hero-main">
      <div>
        <div style="font-size:12px;opacity:.85;font-weight:600">${getLang() === 'bn' ? 'মোট পাবো (সব টিউশন ও ব্যাচ)' : 'Total Expected (' + monthLabel(feeMonth) + ')'}</div>
        <div class="pro-hero-amt">${taka(totalExpectedMonth)}</div>
        <div class="pro-hero-sub">${bs.length} active tuition/batch · ✅ ${totalHeldMonth} classes held · 📅 ${totalUpcMonth} upcoming</div>
      </div>
      ${renderProRing(colPct, 'Collected', colPct >= 80 ? '#34D399' : (colPct >= 40 ? '#FBBF24' : '#FCA5A5'))}
    </div>
    <div class="pro-hero-kpis">
      <div class="pro-kpi" onclick="setFeeLedgerTab('paid')">
        <div class="pro-kpi-lbl">${getLang() === 'bn' ? 'পেয়েছি (আদায়)' : 'Collected'}</div>
        <div class="pro-kpi-val" style="color:#6EE7B7">${taka(totalCol)}</div>
        <div class="pro-kpi-sub">${paid.length} paid bill${paid.length === 1 ? '' : 's'}</div>
      </div>
      <div class="pro-kpi" onclick="setFeeLedgerTab('open')">
        <div class="pro-kpi-lbl">${getLang() === 'bn' ? 'বাকি আছে' : 'Remaining Due'}</div>
        <div class="pro-kpi-val" style="color:#FCA5A5">${taka(totalDue)}</div>
        <div class="pro-kpi-sub">${unbilledBatches ? `${unbilledBatches} not billed` : `${open.length} unpaid`}</div>
      </div>
      <div class="pro-kpi">
        <div class="pro-kpi-lbl">${flagOn('expense_tracker') ? (getLang() === 'bn' ? 'নিট লাভ' : 'Net Income') : (getLang() === 'bn' ? 'ক্লাস হয়েছে' : 'Classes Held')}</div>
        <div class="pro-kpi-val" style="color:#FDE68A">${flagOn('expense_tracker') ? taka(totalCol - totalExp) : totalHeldMonth}</div>
        <div class="pro-kpi-sub">${flagOn('expense_tracker') ? `Expenses: ${taka(totalExp)}` : `${totalOffMonth} off · ${totalPostpMonth} postp`}</div>
      </div>
    </div>
  </div>

  <div class="pro-toolbar">
    ${bs.length ? `<button type="button" class="btn sm gold" onclick="generateAllMonthFees('${feeMonth}')">⚡ ${unbilledBatches ? `Generate Bills (${unbilledBatches})` : 'Sync Month Bills'}</button>` : ''}
    ${bs.length ? `<button type="button" class="btn sm ghost" onclick="backfillAllBatchesModal()">⏪ Fill Past Classes</button>` : ''}
    ${open.length ? `<button type="button" class="btn sm ghost" onclick="copyDueSummary()">📩 Copy Due List</button>` : ''}
    ${flagOn('expense_tracker') ? `<button type="button" class="btn sm ghost" onclick="onAddExpense()">💸 + Expense</button>` : ''}
    ${flagOn('data_export') ? `<button type="button" class="btn sm ghost" onclick="onExportFeesCsv()">📥 CSV</button><button type="button" class="btn sm ghost" onclick="onExportBackup()">💾 Backup</button>` : ''}
  </div>

  ${bs.length ? `<div class="card" style="margin-bottom:14px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <div>
        <b style="font-size:15px">📊 ${esc(monthLabel(feeMonth))} — ${getLang() === 'bn' ? 'ব্যাচ অনুযায়ী ক্লাস ও ফি' : 'Batch Class &amp; Fee Breakdown'}</b>
        ${renderStatPills({ held: totalHeldMonth, off: totalOffMonth, postp: totalPostpMonth, missed: totalMissedMonth, upc: totalUpcMonth })}
      </div>
      <div class="pill-tabs">
        <button type="button" class="${feeSumFilter === 'all' ? 'on' : ''}" onclick="setFeeSumFilter('all')">All (${batchSummaries.length})</button>
        <button type="button" class="${feeSumFilter === 'due' ? 'on' : ''}" onclick="setFeeSumFilter('due')">Due (${dueBatches.length})</button>
        <button type="button" class="${feeSumFilter === 'paid' ? 'on' : ''}" onclick="setFeeSumFilter('paid')">Paid (${paidBatches.length})</button>
      </div>
    </div>
    <div class="grid2" style="gap:10px">
      ${shownSummaries.length ? shownSummaries.map(x => {
        const isPaid = x.billedCount > 0 && x.dueAmt <= 0;
        const isPartial = x.billedCount > 0 && x.paidAmt > 0 && x.dueAmt > 0;
        const cardCls = x.billedCount === 0 ? 'is-unbilled' : (isPaid ? 'is-paid' : (isPartial ? 'is-partial' : 'is-due'));
        const stTag = x.isMonthOff
          ? tag('⏸️ Month Off', 'warn')
          : (x.billedCount === 0
            ? tag('Not Billed', 'warn')
            : (isPaid ? tag('Paid ✓', 'public') : (isPartial ? tag('Partial', 'warn') : tag('Unpaid', 'bad'))));
        const feePct = x.expected > 0 ? Math.min(100, Math.round((x.paidAmt / x.expected) * 100)) : 0;
        return `<div class="sum-card ${cardCls}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
            <div style="min-width:0;cursor:pointer" onclick="go('batch',{id:'${x.b.id}',tab:'fees'})">
              <b style="font-size:14.5px;color:var(--g)">${esc(x.b.name)}</b>
              <div class="muted" style="font-size:11px">${x.b.type === 'single' ? 'Single Tuition' : 'Group Batch'} · ${x.b.fee_type === 'cycle_12' ? (x.b.classes_per_cycle || 12) + '-Class Cycle' : 'Monthly'} · ${feePct}% paid</div>
            </div>
            <div style="text-align:right;flex:0 0 auto">
              <b style="font-size:15px">${taka(x.expected)}</b>
              <div style="margin-top:2px">${stTag}</div>
            </div>
          </div>
          ${renderClassBar(x.held, x.off, x.missed, x.postp, x.upc, x.targetCls)}
          ${renderStatPills(x)}
          <div class="sum-foot">
            <span>Paid <b style="color:var(--ok)">${taka(x.paidAmt)}</b> · Due <b style="color:${x.dueAmt > 0 ? 'var(--bad)' : 'var(--ok)'}">${taka(x.dueAmt)}</b></span>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              ${x.singleFee ? `<button type="button" class="btn sm ghost" onclick="manageFeeModal('${x.singleFee.id}')" title="Edit Bill / Payments">✏️</button>` : ''}
              ${x.singleOpenFee ? `<button type="button" class="btn sm ghost" onclick="sendFeeReminder('${x.singleOpenFee.id}')" title="Send Reminder">🔔</button>` : ''}
              ${x.billedCount === 0
                ? `<button type="button" class="btn sm" onclick="genFees('${x.b.id}','${feeMonth}')">⚡ Create Bill</button>`
                : (x.singleOpenFee
                  ? `<button type="button" class="btn sm" onclick="receive('${x.singleOpenFee.id}',${x.dueAmt})">💳 Receive</button>`
                  : (x.singlePaidFee && flagOn('fee_receipt')
                    ? `<button type="button" class="btn sm ghost" onclick="onOpenReceipt('${x.singlePaidFee.id}')">🧾 Receipt</button>`
                    : `<button type="button" class="btn sm ghost" onclick="go('batch',{id:'${x.b.id}',tab:'fees'})">Manage →</button>`))}
            </div>
          </div>
        </div>`;
      }).join('') : `<div class="muted" style="padding:12px;font-size:13px">No batches match this filter for ${esc(monthLabel(feeMonth))}.</div>`}
    </div>
  </div>` : ''}

  ${flagOn('income_charts') ? renderIncomeChart(fsAll) : ''}
  ${flagOn('expense_tracker') && exps.length ? `<h3>💸 Recent Expenses</h3><div class="grid2" style="margin-bottom:14px">${exps.slice(0, 6).map(x => `<div class="card" style="margin:0;display:flex;justify-content:space-between;align-items:center"><div><b>${esc(x.category)}</b> · <span class="muted">${fmtDate(x.expense_date)}</span>${x.note ? `<div class="muted" style="font-size:12px">${esc(x.note)}</div>` : ''}</div><div style="display:flex;align-items:center;gap:8px"><b style="color:var(--bad)">− ${taka(x.amount)}</b><button class="link" style="color:var(--bad)" onclick="onDeleteExpense('${x.id}')">✕</button></div></div>`).join('')}</div>` : ''}

  <div class="fee-filter-bar">
    <div class="tabs" style="margin:0" id="feeLedgerTabs">
      <button type="button" class="${feeLedgerTab === 'open' ? 'on' : ''}" onclick="setFeeLedgerTab('open')">Unpaid (${open.length})</button>
      <button type="button" class="${feeLedgerTab === 'paid' ? 'on' : ''}" onclick="setFeeLedgerTab('paid')">Paid (${paid.length})</button>
      <button type="button" class="${feeLedgerTab === 'all' ? 'on' : ''}" onclick="setFeeLedgerTab('all')">All (${fs.length})</button>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      ${batchOpts.length > 1 ? `<select onchange="setFeeLedgerBatch(this.value)" style="margin:0;padding:6px 10px;font-size:12.5px;width:auto">
        <option value="all" ${feeLedgerBatch === 'all' ? 'selected' : ''}>All Batches</option>
        ${batchOpts.map(([bid, bnm]) => `<option value="${bid}" ${feeLedgerBatch === bid ? 'selected' : ''}>${esc(bnm)}</option>`).join('')}
      </select>` : ''}
      <input id="feeLedgerSearch" value="${esc(feeLedgerQ)}" placeholder="Search student or month..." oninput="setFeeLedgerQ(this.value)" style="margin:0;max-width:200px;padding:6px 10px;font-size:12.5px">
    </div>
  </div>
  <div id="feeLedgerList">${renderFeeLedgerList({ fs, prof, tab: feeLedgerTab, batchId: feeLedgerBatch, qStr: feeLedgerQ, receiptEnabled: flagOn('fee_receipt') })}</div>`);
}
function refreshFeeLedgerDom() {
  if (!feeLedgerCache) return;
  const el = document.getElementById('feeLedgerList');
  if (el) el.innerHTML = renderFeeLedgerList({ fs: feeLedgerCache.fs, prof, tab: feeLedgerTab, batchId: feeLedgerBatch, qStr: feeLedgerQ, receiptEnabled: flagOn('fee_receipt') });
  document.querySelectorAll('#feeLedgerTabs button').forEach((b, i) => b.classList.toggle('on', ['open', 'paid', 'all'][i] === feeLedgerTab));
}
function setFeeLedgerTab(t) { feeLedgerTab = t; refreshFeeLedgerDom(); }
function setFeeLedgerBatch(bid) { feeLedgerBatch = bid; refreshFeeLedgerDom(); }
function setFeeLedgerQ(v) { feeLedgerQ = v; refreshFeeLedgerDom(); }
function copyDueSummary() {
  if (!feeLedgerCache) return;
  const txt = buildDueSummaryText(feeLedgerCache.fs, prof?.name);
  if (!txt) return toast('No unpaid fees to copy!', 'ok');
  copyChatText(txt);
}

async function contactReq(id, sid) { await q(sb.from('enroll_requests').update({ status: 'contacted' }).eq('id', id)); openChat(sid); }
async function acceptReq(id, fee) {
  const r = await ask('Accept Join Request', [{ name: 'f', type: 'number', label: 'Agreed Monthly/Cycle Fee (৳)', value: fee }], 'Accept & Add');
  if (!r) return;
  await q(sb.rpc('accept_enroll_request', { p_request: id, p_fee: +r.f || null }));
  toast('Student added to batch!', 'ok'); draw();
}
async function declineReq(id) {
  if (!await ask('Decline Request?', [{ type: 'note', label: 'The student will not be added.' }], 'Decline')) return;
  await q(sb.from('enroll_requests').update({ status: 'rejected' }).eq('id', id)); draw();
}
async function openChat(other) { const room = await q(sb.rpc('open_direct_chat', { other })); go('chat', { room }); }
async function openBatchChat(bid) {
  const rm = await q(sb.from('chat_rooms').select('id').eq('batch_id', bid).maybeSingle());
  if (!rm) return toast('Chat room not ready', 'bad');
  go('chat', { room: rm.id });
}

async function exploreView() {
  if (mode === 'teacher' && !view._exInit) { exTab = 'students'; view._exInit = true; }
  const areaQuery = [exArea, exDist, exDiv].filter(Boolean).join(', ');
  const [ts, bs, fl, rq, pcs, myBatches, stuList] = await Promise.all([
    q(sb.from('teacher_profiles').select('*,profiles(name,area,photo_url)').neq('user_id', me.id).order('follower_count', { ascending: false }).limit(60)),
    q(sb.from('batches').select('*,profiles!teacher_id(name,area)').eq('visibility', 'public').neq('status', 'archived').neq('teacher_id', me.id).order('created_at', { ascending: false }).limit(60)),
    q(sb.from('follows').select('teacher_id').eq('student_id', me.id)),
    q(sb.from('enroll_requests').select('batch_id,status').eq('student_id', me.id)),
    sb.from('profile_contacts').select('user_id,phone,whatsapp').then(r => r.data || []),
    mode === 'teacher' ? q(sb.from('batches').select('id,name,default_fee').eq('teacher_id', me.id).neq('status', 'archived').eq('member_mode', 'linked_or_named')) : Promise.resolve([]),
    exTab === 'students' ? sb.rpc('search_students_directory', { p_q: exQ, p_class: exStuCls, p_group: exStuGrp, p_area: exArea || exDist || exDiv }).then(r => r.data || []) : Promise.resolve([])
  ]);

  const fol = new Set(fl.map(x => x.teacher_id));
  const req = Object.fromEntries(rq.map(x => [x.batch_id, x.status]));
  const contactMap = Object.fromEntries((pcs || []).map(x => [x.user_id, x]));
  const myLoc = parseLoc(prof?.area || '');

  const scoreItem = (locTxt, isFollowed = false) => {
    let sc = isFollowed ? 10 : 0; // Followed teachers & batches always rank FIRST!
    const t = String(locTxt || '').toLowerCase();
    if (exArea && t.includes(exArea.toLowerCase())) sc += 3;
    else if (exDist && t.includes(exDist.toLowerCase())) sc += 2;
    else if (myLoc.area && t.includes(myLoc.area.toLowerCase())) sc += 3;
    else if (myLoc.dist && t.includes(myLoc.dist.toLowerCase())) sc += 2;
    return sc;
  };
  const matchFilter = (locTxt, textTxt, lvl) => {
    const l = String(locTxt || '').toLowerCase(), tx = String(textTxt || '').toLowerCase();
    if (exDiv && !l.includes(exDiv.toLowerCase())) return false;
    if (exDist && !l.includes(exDist.toLowerCase())) return false;
    if (exArea && !l.includes(exArea.toLowerCase())) return false;
    if (exLvl !== 'all' && lvl && lvl !== exLvl) return false;
    if (exQ && !tx.includes(exQ.toLowerCase()) && !l.includes(exQ.toLowerCase())) return false;
    return true;
  };

  const fBatches = bs.filter(b => matchFilter((b.location || '') + ' ' + (b.profiles?.area || ''), b.name + ' ' + (b.profiles?.name || '') + ' ' + (b.subject_ids || []).map(subName).join(' '), b.level))
    .sort((a, b) => scoreItem(b.location, fol.has(b.teacher_id)) - scoreItem(a.location, fol.has(a.teacher_id)));

  const fTeachers = ts.filter(t => matchFilter(t.profiles?.area || '', (t.profiles?.name || '') + ' ' + (t.university || '') + ' ' + (t.department || '') + ' ' + (t.qualification || '') + ' ' + (t.subject_ids || []).map(subName).join(' '), null))
    .sort((a, b) => scoreItem(b.profiles?.area, fol.has(b.user_id)) - scoreItem(a.profiles?.area, fol.has(a.user_id)));

  const dists = exDiv ? (BD_DIVISIONS[exDiv] || []) : [];
  const areas = exDist ? (BD_AREAS[exDist] || [exDist + ' Sadar', 'Online']) : [];

  shell(`<div class="page-head"><div><h2>${getLang() === 'bn' ? 'খুঁজুন' : 'Find'}</h2></div></div>

  <div class="tabs" style="max-width:440px">
    <button class="${exTab === 'teachers' ? 'on' : ''}" onclick="setExTab('teachers')">Teachers (${fTeachers.length})</button>
    <button class="${exTab === 'batches' ? 'on' : ''}" onclick="setExTab('batches')">Open Batches (${fBatches.length})</button>
    <button class="${exTab === 'students' ? 'on' : ''}" onclick="setExTab('students')">Students</button>
  </div>

  <div class="loc-bar">
    <div class="ex-search">
      <input id="exSearch" value="${esc(exQ)}" placeholder="${exTab === 'students' ? 'Search student name, school/college, email...' : 'Search name, varsity, subject, or batch...'}" style="margin:0;min-width:180px" onkeydown="if(event.key==='Enter')applyExSearch()">
      <button class="btn sm" style="flex:0 0 auto" onclick="applyExSearch()">Search</button>
    </div>
    <details class="ex-filters" ${areaQuery || exLvl !== 'all' || exStuCls || exStuGrp ? 'open' : ''}><summary>📍 ${esc(areaQuery || (getLang() === 'bn' ? 'সারা বাংলাদেশ' : 'All Bangladesh'))} · ${getLang() === 'bn' ? 'ফিল্টার' : 'Filters'}</summary>
    <div class="loc-head">
      <span class="loc-pill">📍 ${esc(areaQuery || 'All Bangladesh')}</span>
      <div class="badges">
        ${prof?.area ? `<button class="btn sm ghost" onclick="useMyArea()">Near Me</button>` : ''}
        ${(exDiv || exDist || exArea || exQ || exLvl !== 'all' || exStuCls || exStuGrp) ? `<button class="btn sm ghost" onclick="clearExplore()">Reset</button>` : ''}
      </div>
    </div>
    <div class="grid3" style="margin-bottom:8px">
      <select onchange="setExDiv(this.value)" style="margin:0"><option value="">All Divisions</option>${Object.keys(BD_DIVISIONS).map(d => `<option value="${esc(d)}" ${d === exDiv ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
      <select onchange="setExDist(this.value)" style="margin:0"><option value="">All Districts</option>${dists.map(d => `<option value="${esc(d)}" ${d === exDist ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
      <select onchange="setExArea(this.value)" style="margin:0"><option value="">All Areas</option>${areas.map(a => `<option value="${esc(a)}" ${a === exArea ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
    </div>
    <div class="row" style="flex-wrap:wrap">
      ${exTab === 'students' ? `
        <select onchange="setExStuCls(this.value)" style="flex:0 0 130px;margin:0">
          <option value="">All Classes</option>
          ${['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10 (SSC)', 'HSC 1st Year', 'HSC 2nd Year'].map(cl => `<option value="${esc(cl)}" ${exStuCls === cl ? 'selected' : ''}>${esc(cl)}</option>`).join('')}
        </select>
        <select onchange="setExStuGrp(this.value)" style="flex:0 0 120px;margin:0">
          <option value="">All Groups</option>
          ${[['general', 'General'], ['science', 'Science'], ['humanities', 'Humanities'], ['business', 'Business']].map(([v, l]) => `<option value="${v}" ${exStuGrp === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      ` : `
        <select onchange="setExLvl(this.value)" style="flex:0 0 115px;margin:0"><option value="all" ${exLvl === 'all' ? 'selected' : ''}>All Class</option><option value="6-8" ${exLvl === '6-8' ? 'selected' : ''}>6–8</option><option value="9-10" ${exLvl === '9-10' ? 'selected' : ''}>9–10</option><option value="hsc" ${exLvl === 'hsc' ? 'selected' : ''}>HSC</option></select>
      `}
    </div>
    </details>
  </div>

  ${exTab === 'teachers' ? `<div class="grid2">${fTeachers.map(t => {
    const edu = [t.department, t.university].filter(Boolean).join(', ') || t.qualification || '';
    const stLbl = t.study_status === 'graduate' ? 'Graduate' : t.study_status === 'professional' ? 'Professional' : t.university ? 'Pursuing' : '';
    const pc = contactMap[t.user_id];
    const num = pc?.whatsapp || pc?.phone || '';
    const wlink = num ? wa(num, `Assalamu Alaikum ${t.profiles?.name || 'Sir/Madam'}! Ami Tuitly app theke tuition somporke kotha bolte chai.`) : '';
    return `<div class="card" style="margin:0;${fol.has(t.user_id) ? 'border-color:#FDE68A' : ''}">
      <div style="display:flex;gap:12px;align-items:flex-start">
        <div style="cursor:pointer" onclick="go('teacherProfile',{id:'${t.user_id}'})">${avatarHtml(t.profiles?.photo_url, t.profiles?.name, 'md')}</div>
        <div style="min-width:0;flex:1">
          <div class="badges"><b style="cursor:pointer;color:var(--g)" onclick="go('teacherProfile',{id:'${t.user_id}'})">${esc(t.profiles?.name)}</b>${t.is_verified ? tag('verified') : ''}${fol.has(t.user_id) ? tag('⭐ Following', 'public') : ''}${scoreItem(t.profiles?.area) >= 3 ? tag('Nearby', 'nearby') : ''}</div>
          ${edu ? `<div style="font-size:12.5px;font-weight:600;color:#334155;margin-top:2px">🎓 ${esc(edu)} ${stLbl ? '(' + stLbl + ')' : ''}</div>` : ''}
          <div class="muted" style="margin-top:2px">📍 ${esc(t.profiles?.area || 'Area not set')} · <button class="link" style="padding:0;font-size:12px" onclick="viewFollowers('${t.user_id}')">${t.follower_count} followers</button> ${t.rating_count > 0 ? `· ★ ${t.rating_avg} (${t.rating_count})` : ''}</div>
        </div>
      </div>
      ${(t.subject_ids || []).length ? `<div class="sub-chips">${t.subject_ids.slice(0, 5).map(sid => `<span class="sub-chip">${esc(subName(sid) || 'Subject')}</span>`).join('')}</div>` : ''}
      <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn sm" onclick="go('teacherProfile',{id:'${t.user_id}'})">View Profile →</button>
        <button class="btn sm ${fol.has(t.user_id) ? 'ghost' : 'gold'}" onclick="follow('${t.user_id}',${fol.has(t.user_id)})">${fol.has(t.user_id) ? 'Following ✓' : '+ Follow'}</button>
        <button class="btn sm ghost" onclick="openChat('${t.user_id}')">💬 Message</button>
        ${wlink ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(wlink)}">WhatsApp</a>` : ''}
      </div>
    </div>`;
  }).join('') || '<p class="muted">No matching teachers found.</p>'}</div>` : ''}

  ${exTab === 'batches' ? `<div class="grid2">${fBatches.map(b => `<div class="card" style="margin:0;${fol.has(b.teacher_id) ? 'border-color:#FDE68A' : ''}">
    <div class="badges"><b>${esc(b.name)}</b>${b.level ? tag(b.level) : ''}${fol.has(b.teacher_id) ? tag('⭐ Followed Teacher', 'public') : ''}${scoreItem(b.location) >= 3 ? tag('Nearby', 'nearby') : ''}</div>
    ${(b.subject_ids || []).length ? `<div class="sub-chips">${b.subject_ids.map(sid => `<span class="sub-chip">${esc(subName(sid) || 'Subject')}</span>`).join('')}</div>` : ''}
    <div class="muted" style="margin-top:6px">By <b style="color:var(--g);cursor:pointer" onclick="go('teacherProfile',{id:'${b.teacher_id}'})">${esc(b.profiles?.name)}</b> · ${ts.find(t => t.user_id === b.teacher_id)?.show_fee_public && b.default_fee > 0 ? taka(b.default_fee) : 'Contact for fee'} ${b.location ? '· 📍 ' + esc(b.location) : ''}</div>
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${req[b.id] ? tag(req[b.id]) : `<button class="btn sm" onclick="requestJoin('${b.id}','${b.teacher_id}')">Request to Join</button>`}<button class="btn sm ghost" onclick="openChat('${b.teacher_id}')">💬 Message Teacher</button></div>
  </div>`).join('') || '<p class="muted">No matching open batches found.</p>'}</div>` : ''}

  ${exTab === 'students' ? `<div class="grid2">${stuList.map(s => `<div class="card" style="margin:0">
    <div style="display:flex;gap:12px;align-items:flex-start">
      ${avatarHtml(s.photo_url, s.name, 'md')}
      <div style="min-width:0;flex:1">
        <div class="badges"><b>${esc(s.name)}</b>${s.class_level ? tag(s.class_level) : ''}${s.group_name ? tag(s.group_name, 'single') : ''}</div>
        ${s.institute ? `<div style="font-size:12.5px;font-weight:600;color:#334155;margin-top:2px">🏫 ${esc(s.institute)} ${s.medium ? '(' + esc(s.medium) + ')' : ''}</div>` : ''}
        <div class="muted" style="margin-top:2px">📍 ${esc(s.area || 'Area not set')} ${s.email_hint ? '· ' + esc(s.email_hint) : ''}</div>
      </div>
    </div>
    <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
      ${mode === 'teacher' && myBatches.length ? `<button class="btn sm" onclick="quickAddStudentModal('${s.id}',${jsq(s.name)})">+ Add to Batch</button>` : ''}
      <button class="btn sm ghost" onclick="openChat('${s.id}')">💬 Message</button>
    </div>
  </div>`).join('') || `<div class="card muted">${getLang() === 'bn' ? 'কোনো স্টুডেন্ট পাওয়া যায়নি।' : 'No matching students found.'}</div>`}</div>` : ''}`);
}

async function quickAddStudentModal(sid, sname) {
  const bs = await q(sb.from('batches').select('id,name,default_fee').eq('teacher_id', me.id).neq('status', 'archived').eq('member_mode', 'linked_or_named'));
  if (!bs.length) return toast('Create a batch or single student tuition first', 'bad');
  const r = await ask('Add ' + sname + ' to Tuition / Batch', [
    { name: 'bid', type: 'select', label: 'Select Batch / Tuition', options: bs.map(b => [b.id, `${b.name} (${taka(b.default_fee)})`]) },
    { name: 'fee', type: 'number', label: 'Agreed Fee (৳)', value: bs[0].default_fee || 0 }
  ], 'Add & Link Student');
  if (!r || !r.bid) return;
  await q(sb.from('batch_members').insert({ batch_id: r.bid, member_type: 'linked', student_id: sid, display_name: sname, fee_amount: +r.fee || 0 }));
  await sb.from('notifications').insert({ user_id: sid, title: 'Added to a Batch!', body: (prof?.name || 'Your teacher') + ' added you to a batch on Tuitly.', type: 'enroll', ref_id: r.bid });
  toast(sname + ' added to batch!', 'ok');
}
function setExTab(t) { exTab = t; draw(); }
function setExDiv(v) { exDiv = v; exDist = ''; exArea = ''; draw(); }
function setExDist(v) { exDist = v; exArea = ''; draw(); }
function setExArea(v) { exArea = v; draw(); }
function setExLvl(v) { exLvl = v; draw(); }
function setExStuCls(v) { exStuCls = v; draw(); }
function setExStuGrp(v) { exStuGrp = v; draw(); }
function applyExSearch() { exQ = val('exSearch'); draw(); }
function useMyArea() { const p = parseLoc(prof?.area || ''); exDiv = p.div; exDist = p.dist; exArea = p.area; draw(); }
function clearExplore() { exDiv = ''; exDist = ''; exArea = ''; exLvl = 'all'; exQ = ''; exStuCls = ''; exStuGrp = ''; draw(); }

async function teacherProfileView() {
  const tid = view.id;
  const [p, tpRow, cRow, bs, flList, myReq, revList, canRev] = await Promise.all([
    q(sb.from('profiles').select('*').eq('id', tid).single()),
    q(sb.from('teacher_profiles').select('*').eq('user_id', tid).maybeSingle()),
    sb.from('profile_contacts').select('phone,whatsapp').eq('user_id', tid).maybeSingle().then(r => r.data || null),
    q(sb.from('batches').select('*').eq('teacher_id', tid).eq('visibility', 'public').neq('status', 'archived').order('created_at', { ascending: false })),
    q(sb.from('follows').select('student_id,created_at,profiles!student_id(name,area)').eq('teacher_id', tid).order('created_at', { ascending: false })),
    q(sb.from('enroll_requests').select('batch_id,status,request_type').eq('student_id', me.id).eq('teacher_id', tid)),
    q(sb.from('reviews').select('*,profiles!student_id(name)').eq('teacher_id', tid).order('created_at', { ascending: false }).limit(20)),
    sb.rpc('has_studied_with', { t: tid }).then(r => !!r.data)
  ]);
  const isFol = flList.some(f => f.student_id === me.id);
  const reqMap = Object.fromEntries(myReq.map(r => [r.batch_id, r]));
  const phone = cRow?.phone || cRow?.whatsapp || '';
  const waLink = phone ? wa(phone, `Assalamu Alaikum ${p.name || 'Sir/Madam'}! Ami Tuitly app theke apnar batch somporke jante chai.`) : '';

  shell(`<button class="back" onclick="go('explore')">← Back to Find Teachers</button>
  <div class="card">
    <div class="prof-hero">
      ${avatarHtml(p.photo_url, p.name, 'lg')}
      <div style="flex:1;min-width:200px">
        <div class="badges"><h2 style="margin:0">${esc(p.name || 'Teacher')}</h2>${tpRow?.is_verified ? tag('verified') : ''}</div>
        <div style="font-size:13.5px;font-weight:600;color:#334155;margin-top:4px">
          ${tpRow?.university ? `🎓 ${esc(tpRow.university)}` : esc(tpRow?.qualification || 'Private Tutor')}
          ${tpRow?.department ? ' · ' + esc(tpRow.department) : ''}
          ${tpRow?.study_status ? ` (${esc(tpRow.study_status === 'graduate' ? 'Graduate' : tpRow.study_status === 'professional' ? 'Professional' : 'Pursuing')})` : ''}
        </div>
        <div class="muted" style="margin-top:3px">📍 ${esc(p.area || 'Bangladesh')} ${tpRow?.experience_years ? '· ' + tpRow.experience_years + ' yrs exp' : ''}</div>
      </div>
      <div class="tp-actions">
        <button class="btn sm ${isFol ? 'ghost' : 'gold'}" onclick="follow('${tid}',${isFol})">${isFol ? 'Following ✓' : '+ Follow'}</button>
        <button class="btn sm" onclick="openChat('${tid}')">💬 Message</button>
        <button class="btn sm ghost" onclick="shareTeacherProfile('${tid}')">🔗 Share</button>
      </div>
    </div>
    ${tpRow?.bio ? `<p style="margin:0 0 12px;font-size:14px;color:#334155">${esc(tpRow.bio)}</p>` : ''}
    <div class="info-grid">
      ${tpRow?.qualification ? `<div class="info-item"><span>Qualification</span><b>${esc(tpRow.qualification)}</b></div>` : ''}
      ${(tpRow?.levels || []).length ? `<div class="info-item"><span>Classes Taught</span><b>${esc(tpRow.levels.map(x => x.toUpperCase()).join(', '))}</b></div>` : ''}
      ${tpRow?.free_slots ? `<div class="info-item" style="background:#ECFDF5;border-color:#A7F3D0"><span>Available Free Slots</span><b>🕒 ${esc(tpRow.free_slots)}</b></div>` : ''}
    </div>
    ${(tpRow?.subject_ids || []).length ? `<div style="margin-top:10px"><div class="muted" style="font-weight:700;margin-bottom:4px">Subject Specialist</div><div class="sub-chips">${tpRow.subject_ids.map(sid => `<span class="sub-chip">${esc(subName(sid) || 'Subject')}</span>`).join('')}</div></div>` : ''}
    <div class="stats" style="grid-template-columns:repeat(3,1fr);margin:12px 0 0">
      <div class="stat" style="cursor:pointer" onclick="viewFollowers('${tid}')"><div class="lbl">Followers (Tap)</div><div class="val">${flList.length}</div></div>
      <div class="stat"><div class="lbl">Rating</div><div class="val" style="color:#D97706">★ ${tpRow?.rating_count ? tpRow.rating_avg : 'New'}</div><div class="sub">${tpRow?.rating_count || 0} review(s)</div></div>
      <div class="stat"><div class="lbl">Public Batches</div><div class="val">${bs.length}</div></div>
    </div>
    <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
      <div class="muted">${phone ? `📞 Contact: <b>${esc(phone)}</b>` : '🔒 Phone visible after teacher accepts your request or enables public contact — tap Message to chat.'}</div>
      <div class="badges">
        ${waLink ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waLink)}">WhatsApp Teacher</a>` : ''}
        <button class="link" onclick="reportIt('teacher','${tid}')">Report</button>
      </div>
    </div>
  </div>

  <h3>Running &amp; Open Batches (${bs.length})</h3>
  <div class="grid2">${bs.map(b => {
    const rq = reqMap[b.id];
    return `<div class="card" style="margin:0">
      <div class="badges"><b>${esc(b.name)}</b>${tag(b.type)} ${b.level ? tag(b.level) : ''}</div>
      ${(b.subject_ids || []).length ? `<div class="sub-chips">${b.subject_ids.map(sid => `<span class="sub-chip">${esc(subName(sid) || 'Subject')}</span>`).join('')}</div>` : ''}
      <div class="muted" style="margin-top:6px">Fee: <b>${tpd?.show_fee_public && b.default_fee > 0 ? taka(b.default_fee) : 'Contact for fee'}</b> (${b.fee_type === 'cycle_12' ? '12-Class Cycle' : b.fee_type}) ${b.location ? '· 📍 ' + esc(b.location) : ''}</div>
      <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
        ${rq ? tag((rq.request_type === 'demo' ? 'Demo: ' : 'Enroll: ') + rq.status, rq.status) : `
          <button class="btn sm" onclick="requestJoin('${b.id}','${tid}','enroll')">Request to Join</button>
          <button class="btn sm gold" onclick="requestJoin('${b.id}','${tid}','demo')">1-Day Free Demo</button>
        `}
      </div>
    </div>`;
  }).join('') || '<div class="card muted">This teacher has no public batches listed right now.</div>'}</div>

  <div class="page-head" style="margin-top:18px;margin-bottom:8px">
    <h3 style="margin:0">Student Reviews (${revList.length})</h3>
    ${canRev && tid !== me.id ? `<button class="btn sm" onclick="writeReview('${tid}')">★ Write Review</button>` : ''}
  </div>
  <div class="grid2">${revList.map(rv => `<div class="card" style="margin:0">
    <div class="badges"><b>${esc(rv.profiles?.name || 'Student')}</b>${tag('★ ' + rv.rating, 'public')}</div>
    ${rv.comment ? `<p style="margin:6px 0 0;font-size:13.5px;color:#334155">${esc(rv.comment)}</p>` : ''}
  </div>`).join('') || '<div class="card muted">No reviews yet. Enrolled students can leave a verified rating &amp; review.</div>'}</div>`);
}

async function shareTeacherProfile(tid) {
  const url = `${location.origin}${location.pathname}?teacher=${tid}`;
  if (await nativeShare({ title: 'Tuitly Teacher Profile', text: 'Check out my Tuitly Teacher Profile & Batches:', url }, flagOn('native_share_sheet'))) return;
  toast(url, 'ok');
}

async function writeReview(tid) {
  const r = await ask('Rate & Review Teacher', [
    { name: 'rt', type: 'select', label: 'Star Rating', value: '5', options: [['5', '5 ★ — Excellent'], ['4', '4 ★ — Very Good'], ['3', '3 ★ — Good'], ['2', '2 ★ — Fair'], ['1', '1 ★ — Needs Improvement']] },
    { name: 'cm', label: 'Your Review (Teaching quality, notes, behavior)' }
  ], 'Submit Review');
  if (!r) return;
  await q(sb.from('reviews').upsert({ teacher_id: tid, student_id: me.id, rating: +r.rt, comment: r.cm || null }, { onConflict: 'teacher_id,student_id' }));
  toast('Review submitted! Thank you.', 'ok');
  draw();
}

async function viewFollowers(tid) {
  const fl = await q(sb.from('follows').select('student_id,created_at,profiles!student_id(name,area)').eq('teacher_id', tid).order('created_at', { ascending: false }));
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="sheet"><h3>Followers (${fl.length})</h3>
    ${fl.length ? fl.map(f => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(f.profiles?.name || 'Student')}</b><div class="muted" style="font-size:12px">${esc(f.profiles?.area || 'Bangladesh')}</div></div>
      ${f.student_id !== me.id ? `<button class="btn sm ghost" data-chat-uid="${f.student_id}">Message</button>` : ''}
    </div>`).join('') : '<p class="muted">No followers yet.</p>'}
    <button class="btn full" style="margin-top:14px" data-close>Close</button></div>`;
  m.onclick = e => {
    if (e.target === m || e.target.dataset.close !== undefined) m.remove();
    if (e.target.dataset.chatUid) { const uid = e.target.dataset.chatUid; m.remove(); openChat(uid); }
  };
  document.body.appendChild(m);
}
async function requestJoin(bid, tid, rtype = 'enroll') {
  const isDemo = rtype === 'demo';
  const r = await ask(isDemo ? 'Request 1-Day Free Demo Class' : 'Request to Join Batch', [
    { name: 'm', label: isDemo ? 'Preferred day/time & your class/school' : 'Message to teacher (Class, School/College, preferred time)' }
  ], isDemo ? 'Request Demo' : 'Send Request');
  if (!r) return;
  const payload = { batch_id: bid, teacher_id: tid, student_id: me.id, message: r.m || null, request_type: rtype };
  const { error } = await sb.from('enroll_requests').insert(payload);
  if (error) {
    if (error.message.includes('request_type')) {
      await q(sb.from('enroll_requests').insert({ batch_id: bid, teacher_id: tid, student_id: me.id, message: (isDemo ? '[DEMO REQUEST] ' : '') + (r.m || '') }));
    } else { toast(error.message, 'bad'); return; }
  }
  toast(isDemo ? 'Demo class request sent!' : 'Join request sent!', 'ok'); draw();
}
async function follow(tid, on) { await q(on ? sb.from('follows').delete().eq('teacher_id', tid).eq('student_id', me.id) : sb.from('follows').insert({ teacher_id: tid, student_id: me.id })); draw(); }
async function reportIt(type, id) {
  const r = await ask('Report ' + type, [{ name: 'r', label: 'What is wrong?' }], 'Submit Report');
  if (!r || !r.r) return;
  await q(sb.from('reports').insert({ target_type: type, target_id: id, reason: r.r })); toast('Report submitted', 'ok');
}

async function chatView() {
  if (!view.room) {
    const rs = await q(sb.from('chat_rooms').select('*,batches(name)'));
    const other = r => r.user_a === me.id ? r.user_b : r.user_a;
    const ids = [...new Set(rs.filter(r => r.type === 'direct').map(other).filter(Boolean))];
    const roomIds = rs.map(r => r.id);
    const [profs, recentMsgs] = await Promise.all([
      ids.length ? q(sb.from('profiles').select('id,name,photo_url').in('id', ids)) : [],
      roomIds.length ? q(sb.from('messages').select('id,room_id,sender_id,body,msg_type,file_url,file_name,created_at,profiles(name)').in('room_id', roomIds).order('id', { ascending: false }).limit(Math.min(300, roomIds.length * 6))) : []
    ]);
    const profMap = Object.fromEntries((profs || []).map(p => [p.id, p]));
    const latestByRoom = {};
    for (const m of (recentMsgs || [])) {
      if (!latestByRoom[m.room_id]) latestByRoom[m.room_id] = m;
    }
    chatInboxCache = { rs, profMap, latestByRoom };
    return shell(`<div id="chatInboxRoot">${renderProChatInbox({ rs, profMap, latestByRoom, me, filter: chatInboxFilter, query: chatInboxQ })}</div>`);
  }
  const id = view.room;
  const rm = await q(sb.from('chat_rooms').select('*,batches(id,name,teacher_id,cr_user_id)').eq('id', id).single());
  const otherUid = rm.type === 'direct' ? (rm.user_a === me.id ? rm.user_b : rm.user_a) : null;
  const otherProf = otherUid ? await q(sb.from('profiles').select('name,photo_url').eq('id', otherUid).single()) : null;
  const title = rm.type === 'batch' ? rm.batches?.name : (otherProf?.name || 'Direct Chat');
  const isRoomAdmin = rm.type === 'batch' && (rm.batches?.teacher_id === me.id || rm.batches?.cr_user_id === me.id);
  const isQuiet = !!rm.only_admins_can_send;
  const canSend = !isQuiet || isRoomAdmin;
  view.isRoomAdmin = isRoomAdmin;
  const anns = rm.batch_id ? await q(sb.from('announcements').select('*').eq('batch_id', rm.batch_id).order('created_at', { ascending: false }).limit(2)) : [];

  const av = rm.type === 'batch'
    ? `<div class="chat-grp-av" style="width:40px;height:40px;font-size:18px" aria-hidden="true">👥</div>`
    : avatarHtml(otherProf?.photo_url, title, 40);

  shell(`${isChatPopup ? '' : `<button class="back" onclick="replyTarget=null;chatTab='all';chatQ='';go('chat')">← All Chats</button>
    <div class="page-head" style="margin-bottom:8px">
      <div style="display:flex;align-items:center;gap:10px;min-width:0">
        ${av}
        <div style="min-width:0">
          <h2 style="margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(title)}</h2>
          <div id="chatPresence" class="page-sub" style="margin:0">${rm.type === 'batch' ? 'Batch Group · Private Storage' : 'Direct Chat · Private Storage'}</div>
        </div>
      </div>
      <div class="badges">
        ${flagOn('chat_heads_quick_reply') ? `<button class="btn sm ghost" onclick="floatThisChat('${id}',${jsq(title)})" title="Minimize to Floating Chat Head">💬 Float</button>` : ''}
        ${isRoomAdmin ? `<button class="btn sm ${isQuiet ? 'danger' : 'ghost'}" onclick="toggleQuiet('${id}',${!isQuiet})">${isQuiet ? '🔇 Quiet ON' : '🔊 All Chat'}</button>` : ''}
        ${isRoomAdmin ? `<button class="btn sm gold" onclick="postAnnouncement('${rm.batch_id}','${rm.batches.teacher_id}')">+ Pin Notice</button>` : ''}
      </div>
    </div>`}
    ${anns.length ? `<div class="banner-pin">${anns.map(a => `<div><b>[${esc(a.type.replace('_', ' ').toUpperCase())}] ${esc(a.title)}:</b> ${esc(a.body || '')}</div>`).join('')}</div>` : ''}
    ${isChatPopup ? '' : `<div class="chat-tools">
      <div class="chat-tabs">
        ${[['all', 'All'], ['notes', 'Notes/PDF'], ['photos', 'Photos'], ['voice', 'Voice']].map(([k, l]) => `<button type="button" class="${chatTab === k ? 'on' : ''}" onclick="setChatTab('${k}','${id}')">${l}</button>`).join('')}
      </div>
      <input id="chatSearch" value="${esc(chatQ)}" placeholder="Search messages or notes..." oninput="setChatQ(this.value,'${id}')" style="margin:0;max-width:220px;padding:6px 10px;font-size:12.5px">
    </div>`}
    <div style="position:relative;${isChatPopup ? 'flex:1;display:flex;flex-direction:column;min-height:0' : ''}">
      <div id="msgs" class="msgs"></div>
      <button type="button" id="scrollBotBtn" class="scroll-bot-btn" style="display:none" onclick="scrollMsgsBottom()" title="Jump to latest">↓</button>
    </div>
    <div id="typingBar" class="typing-bar" style="display:none"></div>
    <div id="replyBar" class="reply-bar" style="display:none">
      <div style="min-width:0;flex:1"><b id="replyWho"></b>: <span id="replyPrev" class="muted"></span></div>
      <button type="button" class="link" style="padding:0" onclick="clearReply()">✕</button>
    </div>
    <div id="recBar" class="rec-bar" style="display:none">
      <span>🔴 Recording voice note... <b id="recTimer">00:00</b></span>
      <div class="badges">
        <button type="button" class="btn sm ghost" onclick="cancelVoice()">Cancel</button>
        <button type="button" class="btn sm" onclick="stopAndSendVoice('${id}')">Send Voice</button>
      </div>
    </div>
    ${canSend && mode === 'teacher' ? `<div class="quick-replies">${TEACHER_QUICK_REPLIES.map(t => `<button type="button" class="qr-chip" onclick="useQuickReply(${jsq(t)})">${esc(t)}</button>`).join('')}</div>` : ''}
    ${canSend ? `<div class="composer">
      <input type="file" id="cf" hidden accept="*/*" onchange="pickFile('${id}')">
      <button type="button" class="plus" onclick="document.getElementById('cf').click()" title="Attach Photo, PDF, Word, Excel, Notes (max 20MB)">+</button>
      <button type="button" id="micBtn" class="mic-btn" onclick="toggleVoice('${id}')" title="Record Voice Message">🎙️</button>
      <textarea id="mt" rows="1" class="chat-ta" placeholder="${getLang() === 'bn' ? 'মেসেজ লিখুন...' : 'Message...'}" oninput="onChatInput('${id}')" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendMsg('${id}');}"></textarea>
      <button type="button" class="btn" onclick="sendMsg('${id}')">Send</button>
    </div>` : `<div class="quiet-banner">🔇 Quiet Mode is ON — Only Teacher &amp; CR can send messages right now.</div>`}`);

  await loadMsgs(id);
  const msgsEl = document.getElementById('msgs');
  if (msgsEl) {
    msgsEl.onscroll = () => {
      const btn = document.getElementById('scrollBotBtn');
      if (!btn) return;
      const dist = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight;
      btn.style.display = dist > 180 ? 'flex' : 'none';
    };
  }

  if (ch) sb.removeChannel(ch);
  typingTimerMap = {};
  ch = sb.channel('room-' + id, { config: { presence: { key: me.id } } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'room_id=eq.' + id }, () => loadMsgs(id))
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (!payload || payload.uid === me.id) return;
      if (typingTimerMap[payload.uid]) clearTimeout(typingTimerMap[payload.uid].t);
      typingTimerMap[payload.uid] = {
        name: payload.name || 'Someone',
        t: setTimeout(() => { delete typingTimerMap[payload.uid]; renderTypingBar(); }, 3000)
      };
      renderTypingBar();
    })
    .on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState();
      const onlineIds = Object.keys(st || {});
      const pEl = document.getElementById('chatPresence');
      if (!pEl) return;
      if (rm.type === 'direct') {
        const isOtherOn = otherUid && onlineIds.includes(otherUid);
        pEl.innerHTML = isOtherOn ? '<span class="online-dot"></span> Online now' : 'Direct Chat · Private Storage';
      } else {
        const cnt = onlineIds.length;
        pEl.innerHTML = cnt > 1 ? `<span class="online-dot"></span> ${cnt} members online` : 'Batch Group · Private Storage';
      }
    })
    .subscribe(async status => {
      if (status === 'SUBSCRIBED') {
        try { await ch.track({ uid: me.id, name: prof?.name || 'User' }); } catch (_) {}
      }
    });
}
function renderTypingBar() {
  const el = document.getElementById('typingBar');
  if (!el) return;
  const names = Object.values(typingTimerMap).map(x => x.name.split(' ')[0]);
  if (!names.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
  el.style.display = 'flex';
  el.innerHTML = `<span class="typing-dots"><i></i><i></i><i></i></span> <span>${esc(names.slice(0, 2).join(', '))} ${names.length > 1 ? 'are' : 'is'} typing…</span>`;
}
function setInboxFilter(f) {
  chatInboxFilter = f;
  if (chatInboxCache) {
    const root = document.getElementById('chatInboxRoot');
    if (root) { root.innerHTML = renderProChatInbox({ ...chatInboxCache, me, filter: chatInboxFilter, query: chatInboxQ }); return; }
  }
  draw();
}
function setInboxQuery(v) {
  chatInboxQ = v;
  if (chatInboxCache) {
    const root = document.getElementById('chatInboxRoot');
    if (root) {
      root.innerHTML = renderProChatInbox({ ...chatInboxCache, me, filter: chatInboxFilter, query: chatInboxQ });
      const inp = document.getElementById('inboxSearch');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
      return;
    }
  }
  draw();
}
function onChatInput(roomId) {
  const ta = document.getElementById('mt');
  if (ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 110) + 'px';
  }
  const now = Date.now();
  if (ch && now - lastTypingSent > 1800) {
    lastTypingSent = now;
    ch.send({ type: 'broadcast', event: 'typing', payload: { uid: me.id, name: prof?.name || 'User' } });
  }
}
function useQuickReply(text) {
  const ta = document.getElementById('mt');
  if (!ta) return;
  ta.value = text;
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight, 110) + 'px';
  ta.focus();
}
function scrollMsgsBottom() {
  const el = document.getElementById('msgs');
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
}
async function openChatPhoto(path, caption) {
  const u = await getSigned(path);
  if (u) openImageLightbox(u, caption || 'Photo');
  else toast('Could not load photo', 'bad');
}
function onToggleBiometric() { toggleBiometricPref(); nativeHaptic('medium', flagOn('native_haptics')); draw(); }
function floatThisChat(roomId, title) {
  if (window.TuitlyOverlay && typeof window.TuitlyOverlay.openChatHead === 'function') {
    try {
      if (!window.TuitlyOverlay.canDrawOverlays()) {
        toast('Allow "Display over other apps" for Tuitly, then tap Float again!', 'ok');
        window.TuitlyOverlay.requestOverlayPermission();
        return;
      }
      window.TuitlyOverlay.openChatHead(String(roomId || ''), String(title || 'Tuitly Chat'));
      toast('💬 Floating Chat Head active over all apps!', 'ok');
      return;
    } catch (_) {}
  }
  pushChatHead({ roomId, title: title || 'Chat', preview: '', sb, q, me, onOpenFull: rid => go('chat', { room: rid }) });
  go('home');
  toast('Chat minimized to floating bubble!', 'ok');
}
function copyChatMsg(msgId) {
  const m = roomCacheMsgs.find(x => x.id === msgId);
  if (m?.body) copyChatText(m.body);
}
async function postAnnouncement(bid, tid) {
  const r = await ask('Pin Batch Notice (Auto-Notifies All)', [
    { name: 'ty', type: 'select', label: 'Notice Type', options: [['time_change', 'Time Change'], ['place_change', 'Place Change'], ['holiday', 'Holiday / Off'], ['general', 'General']] },
    { name: 'ti', label: 'Title', placeholder: 'e.g., Tomorrow class at 5:00 PM' },
    { name: 'bo', label: 'Details' }
  ], 'Pin & Notify');
  if (!r || !r.ti) return;
  await q(sb.from('announcements').insert({ batch_id: bid, teacher_id: tid, type: r.ty, title: r.ti, body: r.bo || '', is_pinned: true }));
  toast('Pinned & notified batch!', 'ok'); draw();
}
const fmtBytes = b => !b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const isVoiceFile = name => /^(voice_note_|audio_)/i.test(name || '') || /\.(webm|ogg|mp3|m4a|wav)$/i.test(name || '');
const fileExtBadge = name => {
  const ext = (String(name || '').split('.').pop() || 'FILE').toUpperCase().slice(0, 4);
  return ext;
};
const signedCache = {};
async function getSigned(path) {
  if (signedCache[path]) return signedCache[path];
  const { data } = await sb.storage.from('chat-files').createSignedUrl(path, 3600);
  if (data?.signedUrl) signedCache[path] = data.signedUrl;
  return data?.signedUrl || '';
}

const fmtMsgTime = ts => {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
};
const fmtDayLabel = ts => {
  const dStr = iso(new Date(ts));
  if (dStr === today()) return 'Today';
  if (dStr === addDays(-1)) return 'Yesterday';
  return fmtDate(dStr);
};

function renderMsgList(id) {
  const el = document.getElementById('msgs'); if (!el || view.room !== id) return;
  const byId = Object.fromEntries(roomCacheMsgs.map(m => [m.id, m]));
  const qStr = chatQ.toLowerCase();
  const list = roomCacheMsgs.filter(m => {
    if (chatTab === 'notes' && !(m.file_url && m.msg_type !== 'image' && !isVoiceFile(m.file_name))) return false;
    if (chatTab === 'photos' && !(m.file_url && m.msg_type === 'image')) return false;
    if (chatTab === 'voice' && !(m.file_url && isVoiceFile(m.file_name))) return false;
    if (qStr && !(String(m.body || '').toLowerCase().includes(qStr) || String(m.file_name || '').toLowerCase().includes(qStr) || String(m.profiles?.name || '').toLowerCase().includes(qStr))) return false;
    return true;
  });

  let lastDay = '';
  el.innerHTML = list.map(m => {
    const dayLbl = fmtDayLabel(m.created_at);
    const divider = dayLbl !== lastDay ? `<div class="date-div">${esc(dayLbl)}</div>` : '';
    lastDay = dayLbl;

    const mine = m.sender_id === me.id;
    const canDel = mine || view.isRoomAdmin || prof?.is_developer;
    const parent = m.reply_to_id ? byId[m.reply_to_id] : null;
    const quoteHtml = parent ? `<div class="reply-quote" style="cursor:pointer" onclick="scrollToMsg(${parent.id})" title="Jump to message"><b>${esc(parent.profiles?.name || 'User')}:</b> ${esc(parent.file_name || (parent.body || '').slice(0, 70))}</div>` : '';

    let isInvite = false;
    let content = linkifyEscaped(esc(m.body)).replace(/\n/g, '<br>');
    if (!m.file_url && typeof m.body === 'string' && m.body.startsWith('[TUITLY_INVITE|')) {
      const endIdx = m.body.indexOf(']');
      if (endIdx > 0) {
        const parts = m.body.slice(15, endIdx).split('|');
        const invBid = (parts[0] || '').trim(), invCode = (parts[1] || '').trim(), invName = (parts[2] || 'Tuition').trim();
        const invNote = m.body.slice(endIdx + 1).trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invBid);
        if (isUuid) {
          isInvite = true;
          content = `<div style="background:${mine ? 'rgba(255,255,255,.14)' : '#F0FDF4'};border:1px solid ${mine ? 'rgba(255,255,255,.35)' : '#BBF7D0'};border-radius:12px;padding:10px 12px;min-width:210px">
            <div style="font-size:10.5px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;opacity:.85;margin-bottom:3px">🎓 Tuition Invitation</div>
            <div style="font-size:14.5px;font-weight:800;margin-bottom:4px">${esc(invName)}</div>
            ${invNote ? `<div style="font-size:12.5px;opacity:.92;margin-bottom:9px;line-height:1.4">${esc(invNote)}</div>` : ''}
            ${mine
              ? `<div style="font-size:11.5px;font-weight:700;opacity:.9">✓ Invitation sent · Student can join with 1 tap</div>`
              : `<button type="button" class="btn sm full" data-accept-bid="${esc(invBid)}" data-accept-code="${esc(invCode)}" data-accept-name="${esc(invName)}">✓ Accept &amp; Join Tuition</button>`}
          </div>`;
        }
      }
    }
    if (m.file_url) {
      if (isVoiceFile(m.file_name)) {
        content = `<div style="font-size:11.5px;font-weight:700;margin-bottom:2px">🎙️ Voice Note ${fmtBytes(m.file_size) ? '· ' + fmtBytes(m.file_size) : ''}</div><audio class="msg-audio" controls data-signed-media="${esc(m.file_url)}"></audio>`;
      } else if (m.msg_type === 'image') {
        content = `<img class="msg-img" alt="${esc(m.file_name || 'Photo')}" data-signed-img="${esc(m.file_url)}" onclick="openChatPhoto(${jsq(m.file_url)},${jsq(m.file_name || 'Photo')})">`
          + `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11px;opacity:.85;margin-top:4px">`
          + `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.file_name || 'Photo')} ${fmtBytes(m.file_size) ? '· ' + fmtBytes(m.file_size) : ''}</span>`
          + `<button type="button" class="link" style="font-size:11px;font-weight:700;padding:0;flex:0 0 auto" onclick="downloadChatFile(${jsq(m.file_url)},${jsq(m.file_name || 'photo.jpg')})">⬇ Save</button>`
          + `</div>`;
      } else {
        const ext = fileExtBadge(m.file_name);
        const isPdf = /\.pdf$/i.test(m.file_name || '') || ext === 'PDF';
        content = `<div class="msg-file" style="flex-direction:column;align-items:stretch;gap:7px;cursor:default">
          <div style="display:flex;align-items:center;gap:9px;cursor:pointer" onclick="openFile(${jsq(m.file_url)},${jsq(m.file_name || 'Attachment')})">
            <span class="file-badge">${esc(ext)}</span>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.file_name || 'Attachment')}</div>
              <div style="font-size:11px;opacity:.75">${fmtBytes(m.file_size) || (isPdf ? 'PDF Document' : 'Attachment')}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn sm ghost" style="flex:1;padding:4px 8px;font-size:11.5px" onclick="openFile(${jsq(m.file_url)},${jsq(m.file_name || 'Attachment')})">${isPdf ? '👁️ View PDF' : '👁️ Open'}</button>
            <button type="button" class="btn sm" style="flex:1;padding:4px 8px;font-size:11.5px" onclick="downloadChatFile(${jsq(m.file_url)},${jsq(m.file_name || 'file')})">⬇ Download</button>
          </div>
        </div>`;
      }
    }

    const reacts = m.reactions || {};
    const emojis = ['👍', '❤️', '✅'];
    const reactHtml = emojis.map(em => {
      const arr = Array.isArray(reacts[em]) ? reacts[em] : [];
      const hasMe = arr.includes(me.id);
      return `<button type="button" class="react-btn ${hasMe ? 'mine' : ''} ${arr.length ? '' : 'none'}" onclick="reactMsg(${m.id},'${em}','${id}')">${em}${arr.length ? ' ' + arr.length : ''}</button>`;
    }).join('');

    return `${divider}<div class="msg ${mine ? 'me' : ''}" data-msg-id="${m.id}">
      <small>${esc(m.profiles?.name || '')}</small>
      ${quoteHtml}
      <div class="msg-txt">${content}</div>
      <div class="msg-meta">
        <span>${fmtMsgTime(m.created_at)}${mine ? ' · ✓' : ''}</span>
        <span style="display:flex;gap:8px">
          <button type="button" class="msg-act-link" onclick="setReply(${m.id})">Reply</button>
          ${(!m.file_url && !isInvite && m.body) ? `<button type="button" class="msg-act-link" onclick="copyChatMsg(${m.id})">Copy</button>` : ''}
          ${canDel ? `<button type="button" class="msg-act-link" onclick="deleteMsg(${m.id},'${id}')">Delete</button>` : ''}
        </span>
      </div>
      <div class="msg-actions">${reactHtml}</div>
    </div>`;
  }).join('') || '<p class="muted" style="text-align:center;padding:24px 0">No matching messages or files.</p>';

  el.onclick = e => {
    if (!e.target.closest('button,a,audio,img')) e.target.closest('.msg')?.classList.toggle('open');
    const btn = e.target.closest('[data-accept-bid]');
    if (btn) acceptChatInvite(btn.dataset.acceptBid, btn.dataset.acceptCode || '', btn.dataset.acceptName || 'Tuition');
  };
  el.lastElementChild?.scrollIntoView();
  el.querySelectorAll('[data-signed-img]').forEach(async imgEl => { const u = await getSigned(imgEl.dataset.signedImg); if (u) imgEl.src = u; });
  el.querySelectorAll('[data-signed-media]').forEach(async audEl => { const u = await getSigned(audEl.dataset.signedMedia); if (u) audEl.src = u; });
}

async function loadMsgs(id) {
  roomCacheMsgs = await q(sb.from('messages').select('*,profiles(name)').eq('room_id', id).order('id').limit(200));
  if (roomCacheMsgs.length) markRoomSeen(id, roomCacheMsgs[roomCacheMsgs.length - 1].id);
  renderMsgList(id);
}
function setChatTab(t, id) { chatTab = t; draw(); }
function setChatQ(v, id) { chatQ = v; renderMsgList(id); }
function setReply(msgId) {
  const m = roomCacheMsgs.find(x => x.id === msgId); if (!m) return;
  replyTarget = m;
  const bar = document.getElementById('replyBar');
  if (bar) {
    bar.style.display = 'flex';
    document.getElementById('replyWho').textContent = m.profiles?.name || 'User';
    document.getElementById('replyPrev').textContent = m.file_name || (m.body || '').slice(0, 60);
  }
  document.getElementById('mt')?.focus();
}
function clearReply() { replyTarget = null; const bar = document.getElementById('replyBar'); if (bar) bar.style.display = 'none'; }
async function sendMsg(id) {
  const el = document.getElementById('mt'), body = el.value.trim(); if (!body) return;
  el.value = '';
  el.style.height = 'auto';
  const payload = { room_id: id, body };
  if (replyTarget) payload.reply_to_id = replyTarget.id;
  clearReply();
  const { error } = await sb.from('messages').insert(payload);
  if (error) {
    if (error.message.includes('reply_to_id')) { await q(sb.from('messages').insert({ room_id: id, body })); }
    else { toast(error.message, 'bad'); return; }
  }
  nativeHaptic('light', flagOn('native_haptics'));
  loadMsgs(id);
}
async function deleteMsg(msgId, roomId) {
  if (!await ask('Delete this message?', [{ type: 'note', label: 'This removes the message for everyone in the chat.' }], 'Delete')) return;
  await q(sb.from('messages').delete().eq('id', msgId));
  toast('Message deleted'); loadMsgs(roomId);
}
async function reactMsg(msgId, emoji, roomId) {
  const { error } = await sb.rpc('toggle_reaction', { p_msg_id: msgId, p_emoji: emoji });
  if (error) return toast('Run Tuitly_V4_Chat_Patch.sql in Supabase SQL Editor to enable reactions', 'bad');
  loadMsgs(roomId);
}
async function toggleQuiet(roomId, nextVal) {
  const { error } = await sb.from('chat_rooms').update({ only_admins_can_send: nextVal }).eq('id', roomId);
  if (error) return toast('Run Tuitly_V4_Chat_Patch.sql in Supabase SQL Editor to enable Quiet Mode', 'bad');
  toast(nextVal ? 'Quiet Mode ON (Teacher & CR only)' : 'All members can chat now', 'ok');
  draw();
}

async function pickFile(id) {
  const input = document.getElementById('cf');
  let f = input.files[0]; if (!f) return;
  if (flagOn('image_compress') && /^image\//.test(f.type || '')) f = await compressImage(f, 1280, 0.78);
  input.value = '';
  if (f.size > 20 * 1048576) return toast('Max file size is 20 MB', 'bad');
  toast('Uploading ' + f.name + '...');
  const safeName = f.name.replace(/[^\w.-]/g, '_');
  const path = `${id}/${Date.now()}_${safeName}`;
  const up = await sb.storage.from('chat-files').upload(path, f, { contentType: f.type || 'application/octet-stream' });
  if (up.error) return toast(up.error.message, 'bad');
  const mtype = f.type.startsWith('image/') ? 'image' : (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) ? 'pdf' : 'file';
  await q(sb.from('messages').insert({ room_id: id, msg_type: mtype, file_url: path, file_name: f.name, file_size: f.size }));
  toast('Sent: ' + f.name, 'ok'); loadMsgs(id);
}

let mediaRec = null, voiceChunks = [], voiceTimer = null, voiceSecs = 0, voiceRoomId = null, voiceCancel = false;
async function toggleVoice(roomId) {
  if (mediaRec && mediaRec.state === 'recording') return stopAndSendVoice(roomId);
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    return toast('Voice recording not supported on this browser', 'bad');
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
    mediaRec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    voiceChunks = []; voiceSecs = 0; voiceRoomId = roomId; voiceCancel = false;
    mediaRec.ondataavailable = e => { if (e.data && e.data.size > 0) voiceChunks.push(e.data); };
    mediaRec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      clearInterval(voiceTimer);
      const rb = document.getElementById('recBar'); if (rb) rb.style.display = 'none';
      const mb = document.getElementById('micBtn'); if (mb) mb.classList.remove('rec');
      if (voiceCancel || !voiceChunks.length) return;
      const actualMime = mediaRec.mimeType || mime || 'audio/webm';
      const ext = actualMime.includes('mp4') ? 'm4a' : 'webm';
      const blob = new Blob(voiceChunks, { type: actualMime });
      if (blob.size > 20 * 1048576) return toast('Voice note exceeds 20 MB', 'bad');
      toast('Sending voice note...');
      const fname = `voice_note_${Date.now()}.${ext}`;
      const path = `${voiceRoomId}/${fname}`;
      const up = await sb.storage.from('chat-files').upload(path, blob, { contentType: actualMime });
      if (up.error) return toast(up.error.message, 'bad');
      await q(sb.from('messages').insert({ room_id: voiceRoomId, msg_type: 'file', file_url: path, file_name: fname, file_size: blob.size }));
      toast('Voice note sent!', 'ok');
      loadMsgs(voiceRoomId);
    };
    mediaRec.start();
    const rb = document.getElementById('recBar'); if (rb) rb.style.display = 'flex';
    const mb = document.getElementById('micBtn'); if (mb) mb.classList.add('rec');
    voiceTimer = setInterval(() => {
      voiceSecs++;
      const el = document.getElementById('recTimer');
      if (el) el.textContent = String(Math.floor(voiceSecs / 60)).padStart(2, '0') + ':' + String(voiceSecs % 60).padStart(2, '0');
    }, 1000);
  } catch (e) { toast('Microphone permission denied', 'bad'); }
}
function stopAndSendVoice() { if (mediaRec && mediaRec.state === 'recording') mediaRec.stop(); }
function cancelVoice() { voiceCancel = true; if (mediaRec && mediaRec.state === 'recording') mediaRec.stop(); toast('Voice recording cancelled'); }

function appendDownloadParam(u, fileName) {
  try {
    const urlObj = new URL(u);
    urlObj.searchParams.set('download', fileName || 'file');
    return urlObj.toString();
  } catch (_) {
    return u + (u.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(fileName || 'file');
  }
}

async function openExternalSmooth(url) {
  try {
    const Browser = window.Capacitor?.Plugins?.Browser;
    if (Browser?.open) {
      await Browser.open({ url });
      return;
    }
  } catch (_) {}
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function downloadDirectUrl(url, fileName = 'file') {
  if (!url) return toast('File link unavailable', 'bad');
  const dlUrl = appendDownloadParam(url, fileName);
  if (isNativeAndroid()) {
    toast('⬇️ Downloading ' + fileName + '...', 'ok');
    return openExternalSmooth(dlUrl);
  }
  try {
    toast('⬇️ Downloading ' + fileName + '...', 'ok');
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('fetch failed');
    const blob = await resp.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName || 'file';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
  } catch (_) {
    openExternalSmooth(dlUrl);
  }
}

async function downloadChatFile(path, fileName = 'file') {
  const u = await getSigned(path);
  if (!u) return toast('Could not download file', 'bad');
  return downloadDirectUrl(u, fileName);
}

async function openFile(path, fileName = 'Attachment') {
  const u = await getSigned(path);
  if (!u) return toast('Could not open file', 'bad');
  const isPdf = /\.pdf$/i.test(fileName || '') || /\.pdf($|\?)/i.test(path || '');
  if (isPdf) {
    document.getElementById('pdfPrevModal')?.remove();
    const isMob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const viewUrl = isMob
      ? 'https://docs.google.com/gview?embedded=true&url=' + encodeURIComponent(u)
      : u;
    const wrap = document.createElement('div');
    wrap.id = 'pdfPrevModal';
    wrap.className = 'modal';
    wrap.style.padding = '10px';
    wrap.onclick = e => { if (e.target === wrap) wrap.remove(); };
    wrap.innerHTML = `<div class="mbox" style="max-width:860px;width:98%;height:88vh;display:flex;flex-direction:column;padding:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
        <b style="font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">📄 ${esc(fileName)}</b>
        <div style="display:flex;gap:6px;flex:0 0 auto">
          <button type="button" class="btn sm" onclick="downloadDirectUrl(${jsq(u)},${jsq(fileName)})">⬇ Download</button>
          <button type="button" class="btn sm ghost" onclick="openExternalSmooth(${jsq(u)})">↗️ External</button>
          <button type="button" class="btn sm danger" onclick="document.getElementById('pdfPrevModal')?.remove()">✕</button>
        </div>
      </div>
      <iframe src="${esc(viewUrl)}" style="flex:1;width:100%;border:1px solid var(--line);border-radius:10px;background:#fff" title="${esc(fileName)}"></iframe>
    </div>`;
    document.body.appendChild(wrap);
    return;
  }
  return openExternalSmooth(u);
}

async function profileView() {
  const [c, tpd, spd] = await Promise.all([
    q(sb.from('profile_contacts').select('*').eq('user_id', me.id).maybeSingle()),
    tp ? q(sb.from('teacher_profiles').select('*').eq('user_id', me.id).maybeSingle()) : Promise.resolve(null),
    sp ? q(sb.from('student_profiles').select('*').eq('user_id', me.id).maybeSingle()) : Promise.resolve(null)
  ]);
  tpSelectedSubs = Array.isArray(tpd?.subject_ids) ? [...tpd.subject_ids] : [];
  tpSubQ = '';
  const other = mode === 'teacher' ? 'student' : 'teacher';

  const comp = calcProfileCompletion({ prof, contact: c, tpd, spd, tp, sp });
  shell(`<div class="card" style="max-width:760px">
    <div class="prof-hero prof-hero-pro">
      <div id="avatarPreview">${avatarHtml(prof.photo_url, prof.name, 'lg')}</div>
      <div style="flex:1;min-width:200px">
        <h2 style="margin:0">${esc(prof.name || 'Your Profile')}</h2>
        <div class="badges" style="margin-top:5px">
          ${(prof.roles || []).map(r => tag(r)).join('')}
          ${tpd?.is_verified ? tag('verified') : ''}
          ${tpd?.is_featured ? '<span class="tag warn">⭐ Featured</span>' : ''}
        </div>
        <div class="muted" style="margin-top:4px">📍 ${esc(prof.area || 'Set your area below')}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
        <input type="file" id="avFile" accept="image/*" hidden onchange="uploadAvatar()">
        <button type="button" class="btn sm ghost" onclick="document.getElementById('avFile').click()">📷 Change Photo</button>
        ${tp ? `<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          <button type="button" class="btn sm ghost" onclick="go('teacherProfile',{id:'${me.id}'})">👁️ Public View</button>
          ${flagOn('visiting_card') ? `<button type="button" class="btn sm gold" onclick="onOpenVisitingCard()">🪪 Card</button>` : ''}
        </div>` : ''}
      </div>
    </div>
    ${renderProfileProgress(comp)}

    <div class="prof-sec">
      <div class="prof-sec-title">👤 Basic Info &amp; Contact</div>
      <div class="row">
        <div><label>Full Name</label><input id="pn" value="${esc(prof.name)}"></div>
        <div><label>Gender</label><select id="pg">
          <option value="" ${!prof.gender ? 'selected' : ''}>Select</option>
          <option value="male" ${prof.gender === 'male' ? 'selected' : ''}>Male</option>
          <option value="female" ${prof.gender === 'female' ? 'selected' : ''}>Female</option>
          <option value="other" ${prof.gender === 'other' ? 'selected' : ''}>Other</option>
        </select></div>
      </div>
      ${buildLocPicker('pf', prof.area || '', 'Your Area (Division → District → Area)')}
      <div class="row">
        <div><label>Phone Number (Private)</label><input id="pp" value="${esc(c?.phone || '')}" inputmode="tel" placeholder="017XXXXXXXX"></div>
        <div><label>WhatsApp Number</label><input id="pq" value="${esc(c?.whatsapp || '')}" inputmode="tel" placeholder="017XXXXXXXX"></div>
      </div>
    </div>

    ${tp && tpd ? `<div class="prof-sec">
      <div class="prof-sec-title">🎓 Teacher Academic &amp; Specialist Profile</div>
      <div class="row">
        <div><label>University / Institution</label><input id="t_uni" value="${esc(tpd.university || '')}" placeholder="e.g., BUET, Dhaka University, NSU"></div>
        <div><label>Status</label><select id="t_st">
          <option value="pursuing" ${tpd.study_status === 'pursuing' ? 'selected' : ''}>Pursuing (Running Student)</option>
          <option value="graduate" ${tpd.study_status === 'graduate' ? 'selected' : ''}>Graduate</option>
          <option value="professional" ${tpd.study_status === 'professional' ? 'selected' : ''}>Professional / Lecturer</option>
        </select></div>
      </div>
      <div class="row">
        <div><label>Department</label><input id="t_dept" value="${esc(tpd.department || '')}" placeholder="e.g., CSE, Physics, English, BBA"></div>
        <div><label>Experience (Years)</label><input id="t_exp" type="number" min="0" value="${tpd.experience_years ?? 0}"></div>
      </div>
      <div class="row">
        <div><label>Qualification Summary</label><input id="tq" value="${esc(tpd.qualification || '')}" placeholder="e.g., B.Sc in CSE (4th Year)"></div>
        <div><label>Teaching Mode</label><select id="t_mode">
          <option value="both" ${tpd.teaching_mode === 'both' ? 'selected' : ''}>Both (Home &amp; Online)</option>
          <option value="home" ${tpd.teaching_mode === 'home' ? 'selected' : ''}>Home Tuition Only</option>
          <option value="online" ${tpd.teaching_mode === 'online' ? 'selected' : ''}>Online Only</option>
        </select></div>
      </div>
      <label>Preferred Class Levels</label>
      <div class="days">
        ${[['6-8', 'Class 6–8'], ['9-10', 'Class 9–10 (SSC)'], ['hsc', 'HSC (11–12)']].map(([lv, lb]) => `<label><input type="checkbox" name="tlv" value="${lv}" ${(tpd.levels || []).includes(lv) ? 'checked' : ''}> ${lb}</label>`).join('')}
      </div>
      <div class="sub-picker" style="background:var(--bg)">
        <div class="loc-head"><label style="margin:0">Subject Specialist (Select Multiple)</label><span class="muted" id="tpSubCount">${tpSelectedSubs.length} selected</span></div>
        <div id="tpSelChips" class="sub-sel-chips"></div>
        <input id="tpSubSearch" placeholder="Search Physics, Math, গণিত, ICT..." oninput="filterTpSubs(this.value)" style="margin-bottom:6px">
        <div id="tpSubList" class="sub-list"></div>
      </div>
      <label>Available Free Time Slots (For Home/Single Tuition)</label>
      <input id="t_slots" value="${esc(tpd.free_slots || '')}" placeholder="e.g., Sun/Tue/Thu 5:00 PM – 6:30 PM (Bikal)">
      <label>Bio / Teaching Approach</label>
      <textarea id="tb" rows="2" placeholder="Tell students about your teaching style, results, notes...">${esc(tpd.bio || '')}</textarea>
      <label style="display:flex;align-items:center;gap:8px;margin:4px 0 0;cursor:pointer"><input id="tpub" type="checkbox" style="width:auto;margin:0" ${tpd.show_phone_public ? 'checked' : ''}> Show Phone &amp; WhatsApp publicly on my Teacher Profile</label>
    </div>` : ''}

    ${sp && spd ? `<div class="prof-sec">
      <div class="prof-sec-title">📚 Student Academic &amp; Guardian Info</div>
      <div class="row">
        <div><label>Current Class</label><select id="s_cls">
          ${['', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10 (SSC)', 'HSC 1st Year', 'HSC 2nd Year'].map(cl => `<option value="${esc(cl)}" ${spd.class_level === cl ? 'selected' : ''}>${cl || 'Select Class'}</option>`).join('')}
        </select></div>
        <div><label>Group</label><select id="s_grp">
          ${[['general', 'General (6–8)'], ['science', 'Science'], ['humanities', 'Humanities'], ['business', 'Business Studies']].map(([v, l]) => `<option value="${v}" ${spd.group_name === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></div>
      </div>
      <div class="row">
        <div><label>School / College Name</label><input id="s_inst" value="${esc(spd.institute || '')}" placeholder="e.g., Notre Dame College / Ideal School"></div>
        <div><label>Medium / Version</label><select id="s_med">
          ${['Bangla Version', 'English Version', 'English Medium'].map(md => `<option value="${md}" ${(spd.medium || 'Bangla Version') === md ? 'selected' : ''}>${md}</option>`).join('')}
        </select></div>
      </div>
      <div class="row">
        <div><label>Guardian Name</label><input id="s_gn" value="${esc(spd.guardian_name || '')}" placeholder="Father / Mother Name"></div>
        <div><label>Guardian Phone / WhatsApp</label><input id="s_gp" value="${esc(spd.guardian_phone || '')}" inputmode="tel" placeholder="017XXXXXXXX"></div>
      </div>
    </div>` : ''}

    ${tp && flagOn('privacy_controls') ? `<div class="card" style="background:var(--bg)">
      <label style="margin-top:0">🔒 Phone &amp; WhatsApp Privacy (Who can see your contact number?)</label>
      <select id="t_pvis" style="margin:0">
        <option value="enrolled" ${(tpd?.phone_visibility || 'enrolled') === 'enrolled' ? 'selected' : ''}>Only My Enrolled Students (Recommended)</option>
        <option value="everyone" ${tpd?.phone_visibility === 'everyone' ? 'selected' : ''}>Everyone in Explore</option>
        <option value="hidden" ${tpd?.phone_visibility === 'hidden' ? 'selected' : ''}>Hidden (In-App Chat Only)</option>
      </select>
    </div>` : ''}
    ${tp ? `<div class="card" style="background:var(--bg)">
      <label style="margin-top:0">💰 Fee Privacy Controls (Ke tomar fee dekhte parbe?)</label>
      <div class="row" style="margin-top:6px">
        <div>
          <label style="font-size:12px">Outsiders (Explore &amp; Public Profile)</label>
          <select id="t_fee_pub" style="margin:0">
            <option value="0" ${!tpd?.show_fee_public ? 'selected' : ''}>Hidden (Contact for fee)</option>
            <option value="1" ${tpd?.show_fee_public ? 'selected' : ''}>Show Publicly</option>
          </select>
        </div>
        <div>
          <label style="font-size:12px">My Enrolled Students (Fee History)</label>
          <select id="t_fee_stu" style="margin:0">
            <option value="0" ${!tpd?.show_fee_student ? 'selected' : ''}>Hidden (Only payment alerts &amp; reminders)</option>
            <option value="1" ${tpd?.show_fee_student ? 'selected' : ''}>Show Fee Ledger to Students</option>
          </select>
        </div>
      </div>
    </div>` : ''}
    ${tp && flagOn('teacher_nid_verify') ? renderTeacherVerifyCard(tpd) : ''}
    ${renderBiometricProfileCard(flagOn('native_biometric_lock'))}
    ${flagOn('referral_system') ? renderReferralCard(prof, 0) : ''}
    <div class="row" style="flex-wrap:wrap">
      <button class="btn" onclick="saveProfile()">💾 Save Full Profile</button>
      <button class="btn gold" onclick="enableMobilePush()">🔔 ${('Notification' in window && Notification.permission === 'granted') ? 'Mobile Push Active' : 'Enable Mobile Push'}</button>
    </div>
    <div class="row" style="margin-top:8px">
      ${tp && sp ? '' : `<button class="btn ghost" onclick="chooseRole('${other}',true)">Also Enable ${other.toUpperCase()} Mode</button>`}
      <button class="btn danger" onclick="signOut()">Sign Out</button> <a class="btn ghost" href="privacy.html" target="_blank" rel="noopener">🔒 Privacy Policy</a>
    </div>
  </div>`);
  if (tp && tpd) renderTpSubs();
}

function renderTpSubs() {
  const chipsEl = document.getElementById('tpSelChips'), listEl = document.getElementById('tpSubList'), cntEl = document.getElementById('tpSubCount');
  if (!chipsEl || !listEl) return;
  if (cntEl) cntEl.textContent = tpSelectedSubs.length + ' selected';
  chipsEl.innerHTML = tpSelectedSubs.map(id => {
    const s = allSubs.find(x => x.id === id);
    return s ? `<span class="sub-sel-chip">${esc(s.name_en)} <button type="button" onclick="toggleTpSub('${id}')">×</button></span>` : '';
  }).join('') || '<span class="muted" style="font-size:12px">Tap subjects you specialize in below.</span>';
  const qStr = tpSubQ.toLowerCase();
  const filtered = allSubs.filter(s => s.is_active && (!qStr || s.name_en.toLowerCase().includes(qStr) || (s.name_bn || '').toLowerCase().includes(qStr)));
  listEl.innerHTML = filtered.slice(0, 40).map(s => {
    const picked = tpSelectedSubs.includes(s.id);
    return `<button type="button" class="sub-opt ${picked ? 'picked' : ''}" onclick="toggleTpSub('${s.id}')">${picked ? '✓ ' : '+ '}[${esc(s.level.toUpperCase())}] ${esc(s.name_en)}</button>`;
  }).join('');
}
function toggleTpSub(id) { const i = tpSelectedSubs.indexOf(id); if (i >= 0) tpSelectedSubs.splice(i, 1); else tpSelectedSubs.push(id); renderTpSubs(); }
function filterTpSubs(v) { tpSubQ = v; renderTpSubs(); }

async function uploadAvatar() {
  let f = document.getElementById('avFile')?.files[0]; if (!f) return;
  if (flagOn('image_compress')) f = await compressImage(f, 640, 0.82);
  if (f.size > 5 * 1048576) return toast('Photo must be under 5 MB', 'bad');
  toast('Uploading profile photo...');
  const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${me.id}/avatar_${Date.now()}.${ext}`;
  const up = await sb.storage.from('avatars').upload(path, f, { upsert: true, contentType: f.type });
  if (up.error) return toast('Run Tuitly_V7_Profile_Patch.sql in Supabase first: ' + up.error.message, 'bad');
  const { data } = sb.storage.from('avatars').getPublicUrl(path);
  prof.photo_url = data.publicUrl;
  await q(sb.from('profiles').update({ photo_url: prof.photo_url }).eq('id', me.id));
  toast('Profile photo updated!', 'ok');
  draw();
}

async function saveProfile() {
  prof.name = val('pn'); prof.area = readLocPicker('pf') || prof.area; prof.gender = val('pg') || null;
  await q(sb.from('profiles').update({ name: prof.name, area: prof.area || null, gender: prof.gender }).eq('id', me.id));
  await q(sb.from('profile_contacts').update({ phone: val('pp') || null, whatsapp: val('pq') || null }).eq('user_id', me.id));

  if (tp && document.getElementById('tq')) {
    const tlv = [...document.querySelectorAll('input[name=tlv]:checked')].map(x => x.value);
    const { error } = await sb.from('teacher_profiles').update({
      university: val('t_uni') || null,
      study_status: val('t_st') || 'pursuing',
      department: val('t_dept') || null,
      experience_years: +val('t_exp') || 0,
      qualification: val('tq') || null,
      teaching_mode: val('t_mode') || 'both',
      levels: tlv,
      subject_ids: [...tpSelectedSubs],
      free_slots: val('t_slots') || '', ...(document.getElementById('t_pvis') ? { phone_visibility: val('t_pvis') } : {}),
      bio: val('tb') || null,
      show_phone_public: !!document.getElementById('tpub')?.checked,
      ...(document.getElementById('t_fee_pub') ? { show_fee_public: val('t_fee_pub') === '1' } : {}),
      ...(document.getElementById('t_fee_stu') ? { show_fee_student: val('t_fee_stu') === '1' } : {})
    }).eq('user_id', me.id);
    if (error) return toast('Run Fee Privacy SQL in Supabase first: ' + error.message, 'bad');
  }

  if (sp && document.getElementById('s_cls')) {
    const { error } = await sb.from('student_profiles').update({
      class_level: val('s_cls') || null,
      group_name: val('s_grp') || 'general',
      institute: val('s_inst') || null,
      medium: val('s_med') || 'Bangla Version',
      guardian_name: val('s_gn') || null,
      guardian_phone: val('s_gp') || null
    }).eq('user_id', me.id);
    if (error) return toast('Run Tuitly_V7_Profile_Patch.sql in Supabase first: ' + error.message, 'bad');
  }
  toast('Full profile saved!', 'ok');
  draw();
}

async function adminView() {
  if (!prof.is_developer) return go('home');
  const [us, rp, ps] = await Promise.all([
    q(sb.from('profiles').select('id,name,roles,status,teacher_profiles(is_verified,is_featured,verification_status,verification_doc_url)').order('created_at', { ascending: false }).limit(60)),
    q(sb.from('reports').select('*').eq('status', 'open').order('created_at')),
    q(sb.from('platform_settings').select('*').eq('id', 1).single())
  ]);
  const pendingVerify = us.filter(u => { const t = [].concat(u.teacher_profiles || [])[0]; return t?.verification_status === 'pending' && t?.verification_doc_url; });
  shell(`<div class="page-head"><div><h2>Developer Super-Admin</h2><div class="page-sub">Feature switches, teacher verification, users, reports &amp; future commission control</div></div></div>
  ${renderAdminFeatureFlags({ ...DEFAULT_FLAGS, ...(ps.feature_flags || {}) })}
  ${renderApkUpdateCard(ps.feature_flags || {})}
  ${pendingVerify.length ? `<div class="card" style="border-left:4px solid var(--gold);margin-bottom:14px">
    <h3 style="margin-top:0">🪪 Pending Teacher NID Verifications (${pendingVerify.length})</h3>
    <div class="grid2">${pendingVerify.map(u => {
      const t = [].concat(u.teacher_profiles || [])[0];
      return `<div class="card" style="margin:0"><div class="badges"><b>${esc(u.name)}</b>${tag('Pending Review', 'warn')}</div>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn sm ghost" onclick="onOpenVerifyDoc(${jsq(t.verification_doc_url)})">👁️ View NID/ID</button>
          <button class="btn sm" onclick="onDecideVerify('${u.id}',true)">✔ Approve</button>
          <button class="btn sm danger" onclick="onDecideVerify('${u.id}',false)">✕ Reject</button>
        </div></div>`;
    }).join('')}</div>
  </div>` : ''}
  <div class="card" style="max-width:560px">
    <h3 style="margin-top:0">Future Teacher Commission (Currently ${ps.commission_enabled ? 'ON' : 'OFF'})</h3>
    <div class="row">
      <div><label>Commission Enabled</label><select id="ac_en"><option value="false" ${!ps.commission_enabled ? 'selected' : ''}>OFF (100% Free)</option><option value="true" ${ps.commission_enabled ? 'selected' : ''}>ON</option></select></div>
      <div><label>Commission %</label><input id="ac_pc" type="number" value="${ps.commission_percent}"></div>
      <div><label>Free Batch Limit</label><input id="ac_bl" type="number" value="${ps.free_batch_limit ?? 999}"></div>
    </div>
    <button class="btn sm" onclick="saveSettings()">Save Settings</button>
  </div>
  <h3>Users (${us.length})</h3>
  <div class="grid2">${us.map(u => {
    const t = [].concat(u.teacher_profiles || [])[0], on = u.status === 'active';
    return `<div class="card" style="margin:0"><div class="badges"><b>${esc(u.name)}</b>${tag(u.status)}${t?.is_verified ? tag('verified') : ''}</div>
      <div class="muted" style="margin-top:4px">${esc(u.roles.join(', '))}</div>
      <div style="margin-top:8px"><button class="link" onclick="setUserStatus('${u.id}','${on ? 'suspended' : 'active'}')">${on ? 'Suspend' : 'Activate'}</button>
      ${t ? `<button class="link" onclick="setVerified('${u.id}',${!t.is_verified})">${t.is_verified ? 'Remove Badge' : 'Verify Teacher'}</button> <button class="link" onclick="setFeatured('${u.id}',${!t.is_featured})">${t.is_featured ? 'Unfeature' : '⭐ Feature'}</button>` : ''}</div></div>`;
  }).join('')}</div>
  <h3>NCTB Subject Manager (${allSubs.length} subjects)</h3>
  <div class="card">
    <div class="page-head" style="margin-bottom:10px">
      <div class="badges">${['all', '6-8', '9-10', 'hsc'].map(lv => `<button class="btn sm ${subLvl === lv ? '' : 'ghost'}" onclick="setSubLvl('${lv}')">${lv.toUpperCase()}</button>`).join('')}</div>
      <button class="btn sm" onclick="addSubjectAdmin()">+ Add Subject</button>
    </div>
    <div class="grid2" style="max-height:300px;overflow-y:auto">${(subLvl === 'all' ? allSubs : allSubs.filter(s => s.level === subLvl)).map(s => `<div class="card" style="margin:0;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div><b style="font-size:13px">${esc(s.name_en)}</b> <span class="muted">${esc(s.name_bn || '')}</span><div class="muted" style="font-size:11px">${esc(s.level.toUpperCase())} · ${esc(s.group_name)}</div></div>
      <button class="btn sm ${s.is_active ? 'ghost' : 'danger'}" onclick="toggleSub('${s.id}',${!s.is_active})">${s.is_active ? 'Active' : 'Hidden'}</button>
    </div>`).join('')}</div>
  </div>
  <h3>Open Reports (${rp.length})</h3>
  <div class="grid2">${rp.map(r => `<div class="card" style="margin:0"><b>${esc(r.target_type)}</b><div class="muted">${esc(r.reason)}</div><button class="link" onclick="resolveReport('${r.id}')">Mark Resolved</button></div>`).join('') || '<p class="muted">No open reports.</p>'}</div>`);
}
function setSubLvl(l) { subLvl = l; draw(); }
async function toggleSub(id, active) { await q(sb.from('subjects').update({ is_active: active }).eq('id', id)); await refreshMeta(); draw(); }
async function addSubjectAdmin() {
  const r = await ask('Add NCTB Subject', [
    { name: 'en', label: 'Subject Name (English)' },
    { name: 'bn', label: 'Subject Name (Bangla, optional)' },
    { name: 'lv', type: 'select', label: 'Level', options: [['6-8', 'Class 6-8'], ['9-10', 'SSC (9-10)'], ['hsc', 'HSC (11-12)']] },
    { name: 'gr', type: 'select', label: 'Group', options: [['common', 'Common'], ['science', 'Science'], ['humanities', 'Humanities'], ['business', 'Business'], ['optional', 'Optional']] }
  ], 'Add Subject');
  if (!r || !r.en) return;
  await q(sb.from('subjects').insert({ code: 'CUST_' + Date.now(), name_en: r.en, name_bn: r.bn || null, level: r.lv, group_name: r.gr, is_active: true }));
  await refreshMeta(); toast('Subject added!', 'ok'); draw();
}
async function saveSettings() {
  await q(sb.from('platform_settings').update({ commission_enabled: val('ac_en') === 'true', commission_percent: +val('ac_pc') || 0, free_batch_limit: +val('ac_bl') || 999 }).eq('id', 1)); freeBatchLimit = +val('ac_bl') || 999;
  toast('Platform settings saved!', 'ok'); draw();
}
async function setUserStatus(id, status) { await q(sb.from('profiles').update({ status }).eq('id', id)); draw(); }
async function setVerified(id, v) { await q(sb.from('teacher_profiles').update({ is_verified: v }).eq('user_id', id)); draw(); }
async function resolveReport(id) { await q(sb.from('reports').update({ status: 'resolved' }).eq('id', id)); draw(); }


function onToggleTheme() { toggleTheme(flagOn('dark_mode')); draw(); }
async function onOpenHoliday() {
  const bs = await q(sb.from('batches').select('id,name').eq('teacher_id', me.id).neq('status', 'archived').order('name'));
  if (!bs.length) return toast('Create a batch first', 'bad');
  await openHolidayModal(sb, q, bs, () => draw());
}
async function onOpenReceipt(feeId, batchName, studentName, studentPhone) {
  const f = await q(sb.from('fees').select('*,batches(name,profiles!teacher_id(name)),batch_members(display_name,phone)').eq('id', feeId).single());
  openFeeReceipt({
    fee: f,
    batchName: batchName || f?.batches?.name || 'Tuition Batch',
    teacherName: f?.batches?.profiles?.name || prof?.name || 'Teacher',
    studentName: studentName || f?.batch_members?.display_name || prof?.name || 'Student',
    studentPhone: studentPhone || f?.batch_members?.phone || ''
  });
}
async function onCreateExam(bid) { await createExamModal(sb, me, allSubs, bid, () => draw()); }
async function onEnterMarks(eid, bid, title, tm) { await enterMarksModal(sb, q, eid, bid, title, tm, () => draw()); }
async function deleteExam(eid) {
  if (!await ask('Delete this exam?', [{ type: 'note', label: 'Removes this exam and all entered student marks.' }], 'Delete')) return;
  await q(sb.from('exams').delete().eq('id', eid));
  toast('Exam deleted'); draw();
}
async function onOpenProgressReport(mid, bid) { await openProgressReport(sb, q, prof, mid, bid); }
async function onOpenGuardianLink(mid, sname, phone, bname) { await openGuardianLinkModal(sb, mid, sname, phone, bname); }
async function onUploadVerifyDoc(el) { await uploadTeacherVerifyDoc(sb, me, el, () => draw()); }
async function onOpenVerifyDoc(path) { await openVerifyDoc(sb, path); }
async function onDecideVerify(uid, approve) {
  let note = null;
  if (!approve) {
    const r = await ask('Reject Verification', [{ name: 'n', label: 'Reason for teacher (optional)', placeholder: 'e.g., Photo is blurry, please re-upload' }], 'Reject');
    if (!r) return;
    note = r.n || null;
  }
  await q(sb.from('teacher_profiles').update({
    is_verified: approve,
    verification_status: approve ? 'approved' : 'rejected',
    verification_note: note
  }).eq('user_id', uid));
  await sb.from('notifications').insert({
    user_id: uid,
    title: approve ? '✔ Teacher Verification Approved!' : 'Verification Update',
    body: approve ? 'Congratulations! Your Tuitly Verified Teacher badge is now active.' : ('Please re-upload your ID.' + (note ? ' Note: ' + note : '')),
    type: 'system'
  });
  toast(approve ? 'Teacher verified!' : 'Verification rejected', 'ok');
  draw();
}
function renderApkUpdateCard(f) {
  return `<div class="card" style="margin-bottom:14px">
    <h3 style="margin-top:0">🚀 Android APK Update Notice</h3>
    <div class="muted" style="margin-bottom:8px">Notun APK release korle version + download link din. Android app-e "Update Now" bar dekhabe. Version obossoi APK-r versionName-er (package.json version) shathe match korbe, e.g. 2.7.0. Dui ghor-i khali rakhle notice bondho hobe.</div>
    <div class="grid2" style="gap:8px">
      <input id="apkVer" placeholder="Latest version, e.g. 2.7.0" value="${esc(f._latest_apk_version || '')}">
      <input id="apkUrl" placeholder="https:// APK download link" value="${esc(f._latest_apk_url || '')}">
    </div>
    <button class="btn sm" style="margin-top:8px" onclick="saveApkUpdate()">Save Update Notice</button>
  </div>`;
}
async function saveApkUpdate() {
  const ver = (document.getElementById('apkVer')?.value || '').trim();
  const url = (document.getElementById('apkUrl')?.value || '').trim();
  if (ver && !/^\d+(\.\d+){0,3}$/.test(ver)) return toast('Version format: 2.7.0', 'bad');
  if (url && !/^https:\/\/[^\s"'<>]+$/i.test(url)) return toast('Link must start with https:// (no spaces)', 'bad');
  const cur = await sb.from('platform_settings').select('feature_flags').eq('id', 1).maybeSingle();
  const next = { ...(cur?.data?.feature_flags || {}) };
  if (ver && url) { next._latest_apk_version = ver; next._latest_apk_url = url; }
  else { delete next._latest_apk_version; delete next._latest_apk_url; }
  const { error } = await sb.from('platform_settings').update({ feature_flags: next }).eq('id', 1);
  if (error) return toast(error.message, 'bad');
  appFlags = { ...DEFAULT_FLAGS, ...next };
  toast(ver && url ? 'Update notice saved!' : 'Update notice cleared', 'ok');
}
async function saveFeatureFlags() {
  const next = {};
  document.querySelectorAll('.flag-chk[data-flag]').forEach(el => { next[el.dataset.flag] = el.checked; });
  // Keep every key that has no checkbox (e.g. _latest_apk_version / _latest_apk_url) so saving switches never wipes them
  const cur = await sb.from('platform_settings').select('feature_flags').eq('id', 1).maybeSingle();
  Object.entries(cur?.data?.feature_flags || {}).forEach(([k, v]) => { if (!(k in next)) next[k] = v; });
  const { error } = await sb.from('platform_settings').update({ feature_flags: next }).eq('id', 1);
  if (error) return toast(error.message.includes('feature_flags') ? 'Run Tuitly_V18_FeatureFlags_and_ProSuite.sql in Supabase first' : error.message, 'bad');
  appFlags = { ...DEFAULT_FLAGS, ...next };
  applyTheme(isFlag(appFlags, 'dark_mode'));
  toast('Feature switches saved & applied!', 'ok');
  draw();
}


function onToggleLang() { toggleLang(); draw(); }
async function onOpenVisitingCard(tid) {
  const [p, tRow] = await Promise.all([
    q(sb.from('profiles').select('*').eq('id', tid).single()),
    q(sb.from('teacher_profiles').select('*').eq('user_id', tid).maybeSingle())
  ]);
  const subsText = (tRow?.subject_ids || []).map(id => subName(id)).filter(Boolean).join(', ');
  await openVisitingCardModal(p, tRow, subsText, tid);
}
async function onAddHomework(bid) { await addHomeworkModal(sb, me, bid, () => draw()); }
async function onReviewHomework(hid, title) { await reviewHomeworkModal(sb, hid, title, () => draw()); }
async function onDeleteHomework(hid) {
  if (!await ask('Delete this homework?', [{ type: 'note', label: 'Removes this assignment and submissions.' }], 'Delete')) return;
  await q(sb.from('homeworks').delete().eq('id', hid));
  toast('Homework deleted'); draw();
}
async function onAddChapter(bid) {
  const r = await ask('📖 Add Syllabus Chapter', [
    { name: 'sj', label: 'Subject (optional)', placeholder: 'e.g., Physics 1st Paper' },
    { name: 'ch', label: 'Chapter Title', placeholder: 'e.g., Ch-2 Vector' }
  ], 'Add Chapter');
  if (!r || !r.ch) return;
  const { error } = await sb.from('syllabus_chapters').insert({ batch_id: bid, teacher_id: me.id, subject_name: r.sj || null, chapter_title: r.ch });
  if (error) return toast(error.message, 'bad');
  toast('Chapter added!', 'ok'); draw();
}
async function onCycleChapter(cid, nextSt) {
  await q(sb.from('syllabus_chapters').update({ status: nextSt, updated_at: new Date().toISOString() }).eq('id', cid));
  toast('Chapter status updated!', 'ok'); draw();
}
async function onDeleteChapter(cid) {
  await q(sb.from('syllabus_chapters').delete().eq('id', cid));
  toast('Chapter removed'); draw();
}
async function onAddExpense() {
  const r = await ask('💸 Record Teaching Expense', [
    { name: 'dt', type: 'date', label: 'Date', value: today() },
    { name: 'cat', type: 'select', label: 'Category', value: 'Transport', options: [['Transport', 'Transport / Bus / Rickshaw'], ['Printing/Sheets', 'Printing / Sheets'], ['Room Rent', 'Room Rent'], ['Internet/Tools', 'Internet / Tools'], ['Other', 'Other']] },
    { name: 'amt', type: 'number', label: 'Amount (৳)', placeholder: 'e.g., 250' },
    { name: 'nt', label: 'Note (optional)', placeholder: 'e.g., HSC Physics sheet photocopy' }
  ], 'Save Expense');
  if (!r || !(+r.amt > 0)) return;
  const { error } = await sb.from('teacher_expenses').insert({ teacher_id: me.id, expense_date: r.dt || today(), category: r.cat, amount: +r.amt, note: r.nt || null });
  if (error) return toast(error.message.includes('teacher_expenses') ? 'Run Tuitly_V19_MegaPro_Patch.sql in Supabase first' : error.message, 'bad');
  toast('Expense saved!', 'ok'); draw();
}
async function onDeleteExpense(id) {
  await q(sb.from('teacher_expenses').delete().eq('id', id));
  toast('Expense removed'); draw();
}
async function onExportFeesCsv() {
  const fs = await q(sb.from('fees').select('*,batches(name),batch_members(display_name)').eq('teacher_id', me.id).order('created_at', { ascending: false }).limit(500));
  downloadCsv('Tuitly-Fees-' + today() + '.csv',
    ['Batch', 'Student', 'Period', 'Amount Due', 'Discount', 'Amount Paid', 'Remaining Due', 'Status'],
    fs.map(f => [f.batches?.name || '', f.batch_members?.display_name || 'Full Batch', f.billing_period, f.amount_due, f.discount, f.amount_paid, Math.max(0, +f.amount_due - +f.discount - +f.amount_paid), f.status])
  );
}
async function onExportBackup() { await exportFullBackup(sb, me); }


async function onOpenBroadcast() { await openBroadcastModal(sb, () => draw()); }
async function onOpenAttRegister(bid) {
  const b = await q(sb.from('batches').select('*').eq('id', bid).single());
  await openAttendanceRegisterModal(sb, q, b);
}
async function onSubmitHomework(hid, title) { await submitHomeworkModal(sb, me, hid, title, () => draw()); }
async function setFeatured(id, v) {
  const { error } = await sb.from('teacher_profiles').update({ is_featured: v }).eq('user_id', id);
  if (error) return toast(error.message.includes('is_featured') ? 'Run Tuitly_V20_Ultimate_Patch.sql in Supabase first' : error.message, 'bad');
  toast(v ? 'Teacher featured!' : 'Removed from featured', 'ok'); draw();
}

Object.assign(window, { quickExtraClassModal, dismissQuickGuide, downloadChatFile, downloadDirectUrl, openExternalSmooth, setFeeSumFilter, copyMonthlySummaryReport, shiftSchedSummaryMonth, setSchedSummaryMonthToday, backfillAllBatchesModal, shiftStuClassMonth, setStuClassMonthToday, sendFeeReminder, manageFeeModal, saveFeeEdit, editPaymentAmt, undoPayment, deleteFeeBill, addCustomFeeModal, pauseBatchMonthModal, backfillPastClassesModal, shiftFeeMonth, setFeeMonthToday, setFeeScope, generateAllMonthFees, saveApkUpdate, schedShiftWeek, schedThisWeek, schedShiftMonth, shareSchedReport, postponeClass, cancelClass, reopenClass, go, setTab, setBFilter, chooseRole, switchMode, signOut, saveBatch, toggleBatchArchive, setCount, setCR, addMember, leaveMember, addRoutine, markHeld, markMissed, openAttendance, genFees, receive, joinCode, saveProfile, contactReq, acceptReq, declineReq, openChat, openBatchChat, requestJoin, follow, reportIt, postAnnouncement, sendMsg, pickFile, openFile, saveSettings, setUserStatus, setVerified, resolveReport, openNotifs, setSubLvl, toggleSub, addSubjectAdmin, onDivChange, onDistChange, onAreaChange, detectGPS, setExDiv, setExDist, setExArea, setExLvl, applyExSearch, useMyArea, clearExplore, toggleVoice, stopAndSendVoice, cancelVoice, toggleNbSub, filterNbSubs, setNbSubLvl, setChatTab, setChatQ, setReply, clearReply, deleteMsg, reactMsg, toggleQuiet, enableMobilePush, deleteBatchPerm, copyCode, searchRegStudents, addLinkedStudent, deleteMemberPerm, viewFollowers, toggleTpSub, filterTpSubs, uploadAvatar, studentLeaveBatch, setExTab, quickAddStudentModal, shareTeacherProfile, writeReview, removeNbStudent, searchNbStudents, pickNbStudent, renderDayTimeRows, deleteRoutine, addSingleClassModal, openLinkOfflineModal, openInviteByMsgModal, sendChatInvite, acceptChatInvite, convertToBatchModal, editBatchModal, editMemberFee, setFeeFilter, addFullBatchFeeModal, addSingleMemberFeeModal, editFeeModal, setExStuCls, setExStuGrp, retryDraw, onToggleTheme, onOpenHoliday, onOpenReceipt, createExamModal: onCreateExam, enterMarksModal: onEnterMarks, deleteExam, openProgressReport: onOpenProgressReport, onOpenGuardianLink, uploadTeacherVerifyDoc: onUploadVerifyDoc, onOpenVerifyDoc, onDecideVerify, saveFeatureFlags, onToggleLang, triggerPwaInstall, dismissPwaInstall, toggleFab, onOpenVisitingCard, onAddHomework, onReviewHomework, onDeleteHomework, onAddChapter, onCycleChapter, onDeleteChapter, onAddExpense, onDeleteExpense, onExportFeesCsv, onExportBackup, onOpenBroadcast, onOpenAttRegister, onSubmitHomework, setFeatured, setInboxFilter, setInboxQuery, onChatInput, useQuickReply, scrollMsgsBottom, openChatPhoto, copyChatMsg, scrollToMsg, pickNbType, setNbFeePreset, setFeeLedgerTab, setFeeLedgerBatch, setFeeLedgerQ, copyDueSummary, setSchedFilter, setBatchQ, switchToNamedMode, floatThisChat, onToggleBiometric, openBatchSchedule, pickRoutinePreset, renderNbDayTimes });

sb.auth.onAuthStateChange((ev, s) => {
  if (ev === 'SIGNED_IN' || ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_OUT') syncNativeAuth(ev === 'SIGNED_OUT' ? null : s);
  if (ev === 'SIGNED_OUT') setTimeout(boot, 0);
  else if (ev === 'SIGNED_IN' && s?.user.id !== me?.id) setTimeout(boot, 0);
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
boot();
