import { esc, toast } from './utils.js';

/* ---------- 1. Bangla / English (বাংলা / EN) Instant Dictionary ---------- */
const DICT = {
  bn: {
    'Tuitions & Batches': 'টিউশন ও ব্যাচ',
    'Schedule': 'রুটিন ও ক্লাস',
    'Fee Ledger': 'ফি ও হিসাব',
    'Find People': 'খুঁজুন',
    'Find Teachers': 'শিক্ষক খুঁজুন',
    'Chat & Notes': 'চ্যাট ও নোটস',
    'My Classes': 'আমার ক্লাস',
    'Admin Panel': 'অ্যাডমিন প্যানেল',
    'Profile': 'প্রোফাইল',
    'Teacher Workspace': 'শিক্ষক ড্যাশবোর্ড',
    'Student Portal': 'শিক্ষার্থী পোর্টাল',
    '+ New Tuition / Batch': '+ নতুন টিউশন / ব্যাচ',
    'Active Tuitions': 'চলমান টিউশন',
    'Active Students': 'সক্রিয় শিক্ষার্থী',
    'Total Collected': 'মোট আদায়',
    'Total Due': 'মোট বকেয়া',
    'Aajker Class': 'আজকের ক্লাস',
    'Open Manage Panel →': 'ব্যাচ পরিচালনা →',
    'Batch Chat': 'ব্যাচ চ্যাট',
    'Save Full Profile': 'প্রোফাইল সেভ করুন',
    'members': 'সদস্য',
    'classes': 'ক্লাস',
    'fees': 'ফি',
    'exams': 'পরীক্ষা',
    'homework': 'হোমওয়ার্ক',
    'syllabus': 'সিলেবাস'
  }
};

export function getLang() {
  try { return localStorage.getItem('tuitly_lang') === 'bn' ? 'bn' : 'en'; } catch (_) { return 'en'; }
}
export function setLang(lang) {
  const v = lang === 'bn' ? 'bn' : 'en';
  try { localStorage.setItem('tuitly_lang', v); } catch (_) {}
  document.documentElement.lang = v;
  toast(v === 'bn' ? 'বাংলা ভাষা চালু হয়েছে' : 'Switched to English', 'ok');
}
export function toggleLang() {
  setLang(getLang() === 'bn' ? 'en' : 'bn');
}
export function t(key) {
  if (getLang() === 'bn' && DICT.bn[key]) return DICT.bn[key];
  return key;
}

/* ---------- 2. PWA Install Banner (Auto-Hides Inside PWABuilder Android APK) ---------- */
let deferredInstallPrompt = null;
export function initPwaInstall() {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) return; // Already running inside PWABuilder APK or installed PWA!
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const bar = document.getElementById('pwaInstallBar');
    if (bar) bar.style.display = 'flex';
  });
}
export function renderPwaInstallBar(enabled) {
  if (!enabled || !deferredInstallPrompt) return '';
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) return '';
  try { if (sessionStorage.getItem('tuitly_pwa_dismissed')) return ''; } catch (_) {}
  return `<div id="pwaInstallBar" class="pwa-bar">
    <div style="display:flex;align-items:center;gap:10px;min-width:0">
      <img src="icon-192.png" width="32" height="32" alt="Tuitly" style="border-radius:8px">
      <div style="min-width:0"><b style="font-size:13px;display:block">Install Tuitly App</b><span class="muted" style="font-size:11.5px">Home screen-e add kore fast access nao (৳0)</span></div>
    </div>
    <div style="display:flex;gap:6px;flex:0 0 auto">
      <button class="btn sm" onclick="triggerPwaInstall()">Install</button>
      <button class="btn sm ghost" onclick="dismissPwaInstall()">✕</button>
    </div>
  </div>`;
}
export async function triggerPwaInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice.catch(() => {});
  deferredInstallPrompt = null;
  const bar = document.getElementById('pwaInstallBar');
  if (bar) bar.remove();
}
export function dismissPwaInstall() {
  try { sessionStorage.setItem('tuitly_pwa_dismissed', '1'); } catch (_) {}
  const bar = document.getElementById('pwaInstallBar');
  if (bar) bar.remove();
}

/* ---------- 3. First-Time 3-Slide Onboarding Modal ---------- */
export function maybeShowOnboarding(enabled) {
  if (!enabled) return;
  try { if (localStorage.getItem('tuitly_onboard_done')) return; } catch (_) { return; }
  const slides = [
    ['📚', 'Welcome to Tuitly!', 'Manage single tuitions, group batches, per-day class routines, attendance & 12-class cycles in one place — 100% free.'],
    ['💳', 'Smart Fees & Instant Alerts', 'Track per-person or full-batch fees, send WhatsApp reminders, and get lock-screen notifications for every update.'],
    ['🤝', 'Offline + Online Seamless Sync', 'Add offline students by name today — when they register later, connect them in 1 tap with 100% history preserved!']
  ];
  let idx = 0;
  const m = document.createElement('div');
  m.className = 'modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  const render = () => {
    const [ic, ti, sub] = slides[idx];
    m.innerHTML = `<div class="sheet" style="max-width:420px;text-align:center;padding:24px 20px">
      <div style="font-size:48px;line-height:1;margin-bottom:10px">${ic}</div>
      <h2 style="margin-bottom:8px">${esc(ti)}</h2>
      <p class="muted" style="line-height:1.55;margin:0 0 18px">${esc(sub)}</p>
      <div style="display:flex;justify-content:center;gap:6px;margin-bottom:18px">
        ${slides.map((_, i) => `<span style="width:${i === idx ? '22px' : '8px'};height:8px;border-radius:99px;background:${i === idx ? 'var(--g)' : 'var(--line)'};transition:all .2s"></span>`).join('')}
      </div>
      <div class="row">
        <button type="button" class="btn ghost" id="obSkip">Skip</button>
        <button type="button" class="btn" id="obNext">${idx < slides.length - 1 ? 'Next →' : 'Get Started'}</button>
      </div>
    </div>`;
    m.querySelector('#obSkip').onclick = finish;
    m.querySelector('#obNext').onclick = () => { if (idx < slides.length - 1) { idx++; render(); } else finish(); };
  };
  const finish = () => {
    try { localStorage.setItem('tuitly_onboard_done', '1'); } catch (_) {}
    m.remove();
  };
  render();
  document.body.appendChild(m);
}

/* ---------- 4. Pull-to-Refresh + Quick Teacher FAB (+) ---------- */
let ptrBound = false;
export function initPullToRefresh(onRefresh) {
  if (ptrBound) return;
  ptrBound = true;
  let startY = 0, pulling = false;
  document.addEventListener('touchstart', e => {
    if (window.scrollY === 0 && !document.querySelector('.modal')) {
      startY = e.touches[0].clientY;
      pulling = true;
    }
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!pulling) return;
    pulling = false;
    const dy = (e.changedTouches[0]?.clientY || 0) - startY;
    if (dy > 95 && window.scrollY === 0) {
      toast('Refreshing...', 'ok');
      onRefresh();
    }
  }, { passive: true });
}

export function renderQuickFab(enabled, isTeacher, showHoliday) {
  if (!enabled || !isTeacher) return '';
  return `<div class="fab-wrap">
    <div id="fabMenu" class="fab-menu" style="display:none">
      <button class="fab-item" onclick="toggleFab();go('newBatch')">📚 New Tuition / Batch</button>
      <button class="fab-item" onclick="toggleFab();go('schedule')">📅 Today's Schedule</button>
      <button class="fab-item" onclick="toggleFab();go('fees')">💳 Fee Ledger</button>
      ${showHoliday ? `<button class="fab-item" onclick="toggleFab();onOpenHoliday()">🎉 Holiday Class Off</button>` : ''}
    </div>
    <button class="fab-btn" onclick="toggleFab()" aria-label="Quick Actions" title="Quick Actions">+</button>
  </div>`;
}

export function toggleFab() {
  const el = document.getElementById('fabMenu');
  if (el) el.style.display = el.style.display === 'none' ? 'flex' : 'none';
}
