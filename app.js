import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const $app = document.getElementById('app');
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const today = () => iso(new Date());
const addDays = n => iso(new Date(Date.now() + n * 864e5));
const hm = (t, period = true) => {
  if (!t) return '';
  let [h, m] = String(t).split(':');
  h = +h;
  const p = h < 4 ? 'Rat' : h < 6 ? 'Vhor' : h < 12 ? 'Sokal' : h < 15 ? 'Dupur' : h < 18 ? 'Bikal' : h < 20 ? 'Sondha' : 'Rat';
  return `${h % 12 || 12}:${(m || '00').slice(0, 2)} ${h >= 12 ? 'PM' : 'AM'}` + (period ? ` (${p})` : '');
};
const hmRange = (s, e) => !s ? '' : (!e ? hm(s, true) : `${hm(s, false)} – ${hm(e, true)}`);
const fmtDate = d => new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const taka = n => '৳' + Number(n || 0).toLocaleString('en-IN');
const tag = (s, cls = '') => `<span class="tag ${cls || s}">${esc(s)}</span>`;
const avatarHtml = (url, name, size = 'sm') => url
  ? `<img class="avatar ${size}" src="${esc(url)}" alt="${esc(name || '')}">`
  : `<span class="avatar ${size}">${esc((name || 'U').trim().slice(0, 1).toUpperCase())}</span>`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const NONE = ['00000000-0000-0000-0000-000000000000'];
const wa = (phone, text) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '88' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
};
const val = id => (document.getElementById(id)?.value || '').trim();

/* ---------- Bangladesh Courier/Foodpanda-style Location Data (8 Divisions, 64 Districts, Popular Areas) ---------- */
const BD_DIVISIONS = {
  'Dhaka': ['Dhaka', 'Gazipur', 'Narayanganj', 'Narsingdi', 'Tangail', 'Munshiganj', 'Manikganj', 'Faridpur', 'Gopalganj', 'Kishoreganj', 'Madaripur', 'Rajbari', 'Shariatpur'],
  'Chattogram': ['Chattogram', 'Cox\'s Bazar', 'Cumilla', 'Brahmanbaria', 'Chandpur', 'Feni', 'Noakhali', 'Lakshmipur', 'Rangamati', 'Bandarban', 'Khagrachhari'],
  'Rajshahi': ['Rajshahi', 'Bogura', 'Pabna', 'Sirajganj', 'Natore', 'Naogaon', 'Chapainawabganj', 'Joypurhat'],
  'Khulna': ['Khulna', 'Jashore', 'Satkhira', 'Kushtia', 'Jhenaidah', 'Bagerhat', 'Chuadanga', 'Magura', 'Meherpur', 'Narail'],
  'Sylhet': ['Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj'],
  'Barishal': ['Barishal', 'Patuakhali', 'Bhola', 'Pirojpur', 'Barguna', 'Jhalokati'],
  'Rangpur': ['Rangpur', 'Dinajpur', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari', 'Panchagarh', 'Thakurgaon'],
  'Mymensingh': ['Mymensingh', 'Jamalpur', 'Netrokona', 'Sherpur']
};

const BD_AREAS = {
  'Dhaka': ['Mirpur-1', 'Mirpur-2', 'Mirpur-10', 'Mirpur-11', 'Mirpur-12', 'Mirpur DOHS', 'Uttara Sector 1-7', 'Uttara Sector 8-14', 'Dhanmondi', 'Mohammadpur', 'Gulshan', 'Banani', 'Bashundhara R/A', 'Badda', 'Rampura', 'Khilgaon', 'Malibagh', 'Motijheel', 'Farmgate', 'Tejgaon', 'Lalbagh', 'Old Dhaka', 'Jatrabari', 'Wari', 'Shyamoli', 'Kallyanpur', 'Savar', 'Keraniganj', 'Online'],
  'Gazipur': ['Tongi', 'Joydebpur', 'Board Bazar', 'Konabari', 'Gazipur Sadar', 'Kaliakair', 'Sreepur', 'Online'],
  'Narayanganj': ['Chashara', 'Fatullah', 'Siddhirganj', 'Narayanganj Sadar', 'Rupganj', 'Sonargaon', 'Bandar', 'Online'],
  'Narsingdi': ['Narsingdi Sadar', 'Madhabdi', 'Shibpur', 'Raipura', 'Palash', 'Ghorashal', 'Belabo', 'Monohardi', 'Online'],
  'Chattogram': ['Agrabad', 'GEC Circle', 'Nasirabad', 'Panchlaish', 'Halishahar', 'Khulshi', 'Kotwali', 'Chawkbazar', 'Patenga', 'Muradpur', 'Bahaddarhat', 'Online'],
  'Cumilla': ['Kandirpar', 'Cumilla Sadar', 'Tomson Bridge', 'Cantonment', 'Laksam', 'Daudkandi', 'Online'],
  'Sylhet': ['Zindabazar', 'Amberkhana', 'Shahjalal Uposhohor', 'Subidbazar', 'Tilagor', 'Mirabazar', 'Sylhet Sadar', 'Online'],
  'Rajshahi': ['Shaheb Bazar', 'Kazla', 'Motihar', 'Talaimari', 'Uposhohor', 'Rajshahi Sadar', 'Online'],
  'Khulna': ['Sonadanga', 'Shib Bari', 'Khalishpur', 'Daulatpur', 'Nirala', 'Khulna Sadar', 'Online'],
  'Mymensingh': ['Town Hall', 'Charpara', 'Ganginarpar', 'Maskanda', 'Mymensingh Sadar', 'Online'],
  'Bogura': ['Satmatha', 'Bogura Sadar', 'Sherpur', 'Online'],
  'Barishal': ['Sadar Road', 'Nathullabad', 'Rupatali', 'Barishal Sadar', 'Online'],
  'Rangpur': ['Jahaj Company More', 'Lalbagh', 'Dhap', 'Rangpur Sadar', 'Online']
};

function parseLoc(str) {
  const parts = String(str || '').split(',').map(x => x.trim()).filter(Boolean);
  let div = '', dist = '', area = '';
  for (const p of parts) {
    if (BD_DIVISIONS[p]) { div = p; continue; }
    for (const [dName, dList] of Object.entries(BD_DIVISIONS)) {
      if (dList.includes(p)) { dist = p; if (!div) div = dName; }
    }
  }
  const rest = parts.filter(p => p !== div && p !== dist);
  area = rest.join(', ');
  return { div, dist, area };
}

function buildLocPicker(prefix, currentVal, label = 'Location (Division → District → Area)') {
  const { div, dist, area } = parseLoc(currentVal);
  const divs = Object.keys(BD_DIVISIONS);
  const dists = div ? (BD_DIVISIONS[div] || []) : [];
  const areas = dist ? (BD_AREAS[dist] || [dist + ' Sadar', 'Online']) : [];
  const isCustom = area && !areas.includes(area);
  return `<div class="loc-box">
    <div class="loc-head">
      <label style="margin:0">${esc(label)}</label>
      <button type="button" class="btn sm ghost" onclick="detectGPS('${prefix}')">📍 Use Current Location</button>
    </div>
    <div class="grid3">
      <select id="${prefix}_div" onchange="onDivChange('${prefix}')" style="margin:0">
        <option value="">Division</option>
        ${divs.map(d => `<option value="${esc(d)}" ${d === div ? 'selected' : ''}>${esc(d)}</option>`).join('')}
      </select>
      <select id="${prefix}_dist" onchange="onDistChange('${prefix}')" style="margin:0">
        <option value="">District</option>
        ${dists.map(d => `<option value="${esc(d)}" ${d === dist ? 'selected' : ''}>${esc(d)}</option>`).join('')}
      </select>
      <select id="${prefix}_area" onchange="onAreaChange('${prefix}')" style="margin:0">
        <option value="">Area / Thana</option>
        ${areas.map(a => `<option value="${esc(a)}" ${a === area ? 'selected' : ''}>${esc(a)}</option>`).join('')}
        <option value="__other__" ${isCustom ? 'selected' : ''}>Other (Type Area)</option>
      </select>
    </div>
    <input id="${prefix}_custom" placeholder="Specific area / road / house (optional)" value="${esc(isCustom ? area : '')}" style="margin:8px 0 0;${isCustom ? '' : 'display:none'}">
  </div>`;
}

function onDivChange(p) {
  const div = val(p + '_div');
  const distEl = document.getElementById(p + '_dist');
  const areaEl = document.getElementById(p + '_area');
  const dists = div ? (BD_DIVISIONS[div] || []) : [];
  distEl.innerHTML = '<option value="">District</option>' + dists.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
  areaEl.innerHTML = '<option value="">Area / Thana</option><option value="__other__">Other (Type Area)</option>';
  const cus = document.getElementById(p + '_custom');
  if (cus) cus.style.display = 'none';
}
function onDistChange(p) {
  const dist = val(p + '_dist');
  const areaEl = document.getElementById(p + '_area');
  const areas = dist ? (BD_AREAS[dist] || [dist + ' Sadar', 'Online']) : [];
  areaEl.innerHTML = '<option value="">Area / Thana</option>' + areas.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('') + '<option value="__other__">Other (Type Area)</option>';
}
function onAreaChange(p) {
  const a = val(p + '_area');
  const cus = document.getElementById(p + '_custom');
  if (cus) cus.style.display = a === '__other__' ? 'block' : 'none';
}
function readLocPicker(p) {
  const div = val(p + '_div'), dist = val(p + '_dist'), aSel = val(p + '_area'), cus = val(p + '_custom');
  const area = aSel === '__other__' ? cus : aSel;
  return [area, dist, div].filter(Boolean).join(', ');
}
async function detectGPS(p) {
  if (!navigator.geolocation) return toast('GPS not supported on this browser', 'bad');
  toast('Detecting your location...');
  navigator.geolocation.getCurrentPosition(async pos => {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&accept-language=en`);
      const d = await r.json();
      const addr = d.address || {};
      const areaName = addr.suburb || addr.neighbourhood || addr.quarter || addr.town || addr.village || addr.city_district || '';
      const rawState = (addr.state || '').replace(' Division', '');
      const rawDist = (addr.state_district || addr.city || addr.county || '').replace(' District', '');
      const divMatch = Object.keys(BD_DIVISIONS).find(x => rawState.toLowerCase().includes(x.toLowerCase())) || 'Dhaka';
      document.getElementById(p + '_div').value = divMatch;
      onDivChange(p);
      const distMatch = (BD_DIVISIONS[divMatch] || []).find(x => rawDist.toLowerCase().includes(x.toLowerCase())) || (BD_DIVISIONS[divMatch] || [])[0] || '';
      if (distMatch) { document.getElementById(p + '_dist').value = distMatch; onDistChange(p); }
      const areaEl = document.getElementById(p + '_area');
      const areas = BD_AREAS[distMatch] || [];
      const exactArea = areas.find(x => areaName && x.toLowerCase().includes(areaName.toLowerCase()));
      if (exactArea) { areaEl.value = exactArea; onAreaChange(p); }
      else if (areaName) { areaEl.value = '__other__'; onAreaChange(p); document.getElementById(p + '_custom').value = areaName; }
      toast('Location detected: ' + (areaName || distMatch), 'ok');
    } catch (e) { toast('Could not auto-fill address; please select manually', 'bad'); }
  }, () => toast('Location permission denied', 'bad'), { timeout: 8000 });
}


if (!SUPABASE_URL || SUPABASE_URL.includes('PASTE')) {
  $app.innerHTML = `<div class="login-wrap"><div class="login"><img src="icon-192.png" width="76" height="76" alt="Tuitly" style="border-radius:16px"><h1>Tuitly</h1><p class="muted">Open <code>config.js</code> and paste your Supabase <b>Project URL</b> and <b>Anon Key</b> to go live.</p></div></div>`;
  throw new Error('config.js not set');
}

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const q = async p => { const { data, error } = await p; if (error) { toast(error.message, 'bad'); throw error; } return data; };

let me, prof, tp, sp, mode, view = { n: 'home' }, tab = 'members', bFilter = 'active', subLvl = 'all', exDiv = '', exDist = '', exArea = '', exLvl = 'all', exQ = '', ch = null, allSubs = [], unreadCount = 0, nbSelectedSubs = [], nbSubQ = '', nbSubLvl = 'all', chatTab = 'all', chatQ = '', replyTarget = null, roomCacheMsgs = [], tpSelectedSubs = [], tpSubQ = '', exTab = 'teachers', exStuCls = '', exStuGrp = '';

/* ---------- auth & roles ---------- */
async function boot() {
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
  await refreshMeta();
  startNotifStream();
  const urlTid = new URLSearchParams(location.search).get('teacher');
  if (urlTid) go('teacherProfile', { id: urlTid });
  else go('home');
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
          <div class="auth-feat">📅 <span>Routine, 12-Class Cycle &amp; Missed/Makeup Tracker</span></div>
          <div class="auth-feat">💳 <span>Fee Ledger, Partial Payments &amp; WhatsApp Reminders</span></div>
          <div class="auth-feat">🎙️ <span>Batch Chat with PDF, Word, Photo &amp; Voice Notes</span></div>
        </div>
      </div>
      <div style="font-size:11.5px;color:#A7F3D0">100% Free · Secure Private Storage · Web &amp; Android</div>
    </div>
    <div class="auth-form-col">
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

  $('#tabSi').onclick = () => { authTab = 'signin'; loginView(); };
  $('#tabSu').onclick = () => { authTab = 'signup'; loginView(); };
  $('#pwToggle').onclick = () => {
    const el = $('#pw');
    const show = el.type === 'password';
    el.type = show ? 'text' : 'password';
    $('#pwToggle').textContent = show ? 'Hide' : 'Show';
  };
  $('#g').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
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
  boot();
}
function switchMode() { mode = mode === 'teacher' ? 'student' : 'teacher'; try { localStorage.mode = mode; } catch (e) {} go('home'); }
function signOut() { try { localStorage.removeItem('mode'); } catch (e) {} sb.auth.signOut(); }
async function refreshMeta() {
  const [subs, ns] = await Promise.all([
    q(sb.from('subjects').select('*').order('level').order('sort_order')),
    q(sb.from('notifications').select('id').eq('is_read', false))
  ]);
  allSubs = subs || [];
  unreadCount = (ns || []).length;
}
const subName = id => (allSubs.find(s => s.id === id) || {}).name_en || '';

/* ---------- Realtime Notifications + Sound + Mobile Lock-Screen Web Push ---------- */
const VAPID_PUBLIC_KEY = 'BMXog-4shSGekXCEM0P787BeZtWxX9T_0xn7Co_gDfWr4e9U2SY-Jk4HBzfqLZuQ0Uoiskz1kIatnWQpBSoE1Z8';
let notifCh = null;

function urlB64ToUint8(b64) {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

function playNotifChime() {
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
      unreadCount++;
      playNotifChime();
      toast('🔔 ' + (n.title || 'New update') + (n.body ? ': ' + n.body.slice(0, 60) : ''), 'ok');
      document.querySelectorAll('.bell-btn').forEach(btn => {
        let dot = btn.querySelector('.bell-dot');
        if (!dot) { dot = document.createElement('span'); dot.className = 'bell-dot'; btn.appendChild(dot); }
        dot.textContent = unreadCount;
      });
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) reg.showNotification(n.title || 'Tuitly', { body: n.body || '', icon: 'icon-192.png' });
          else new Notification(n.title || 'Tuitly', { body: n.body || '', icon: 'icon-192.png' });
        } catch (e) {}
      }
    })
    .subscribe();
}

async function enableMobilePush() {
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
  const ns = await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(20));
  const r = await ask('Notifications (' + ns.length + ')', ns.length
    ? ns.map(n => ({ type: 'note', label: (n.is_read ? '' : '● ') + n.title + ' — ' + (n.body || '') }))
    : [{ type: 'note', label: 'No notifications yet.' }], ns.some(n => !n.is_read) ? 'Mark All Read' : 'Close');
  if (r && ns.some(n => !n.is_read)) {
    await q(sb.from('notifications').update({ is_read: true }).eq('user_id', me.id).eq('is_read', false));
    unreadCount = 0;
    toast('All notifications marked read', 'ok');
    draw();
  }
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
  const act = navItems().some(i => i[0] === view.n) ? view.n : 'home';
  const nav = navItems().map(([k, l, i]) => `<button class="nav ${k === act ? 'on' : ''}" onclick="go('${k}')">${svg(i)}<span>${l}</span></button>`).join('');
  const mobNav = navItems().slice(0, 5).map(([k, l, i]) => `<button class="nav ${k === act ? 'on' : ''}" onclick="go('${k}')">${svg(i)}<span>${l.split(' ')[0]}</span></button>`).join('');
  const sw = tp && sp ? `<button class="chip" onclick="switchMode()">${mode === 'teacher' ? 'Teacher' : 'Student'} ⇄</button>` : '';
  $app.innerHTML = `<div class="app">
    <aside class="side">
      <div class="brand"><img src="icon-192.png" width="38" height="38" alt="Tuitly" style="border-radius:10px"><div style="flex:1"><b>TUITLY</b><span>${mode === 'teacher' ? 'Teacher Workspace' : 'Student Portal'}</span></div><button class="bell-btn" onclick="openNotifs()" title="Notifications">${svg('bell')}${unreadCount ? `<span class="bell-dot">${unreadCount}</span>` : ''}</button></div>
      ${nav}
      <div class="who"><div style="display:flex;align-items:center;gap:9px;margin-bottom:4px">${avatarHtml(prof?.photo_url, prof?.name, 'sm')}<div style="min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(prof?.name || 'User')}</b><span class="muted">${mode === 'teacher' ? 'Teacher' : 'Student'}</span></div></div>${sw}</div>
    </aside>
    <div class="mw">
      <header class="top"><img src="icon-192.png" width="32" height="32" alt="Tuitly" style="border-radius:8px"><b>TUITLY</b><span class="grow"></span>${sw}<button class="bell-btn" onclick="openNotifs()" title="Notifications">${svg('bell')}${unreadCount ? `<span class="bell-dot">${unreadCount}</span>` : ''}</button></header>
      <main>${html}</main>
    </div>
    <nav class="bottom">${mobNav}</nav>
  </div>`;
}

function toast(m, tone = '') {
  const e = document.createElement('div');
  e.className = 'toast' + (tone ? ' ' + tone : '');
  e.textContent = m;
  document.body.appendChild(e);
  setTimeout(() => e.remove(), 3200);
}

function ask(title, fields, okText = 'Save') {
  return new Promise(res => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="sheet"><h3>${esc(title)}</h3>${fields.map(f => f.type === 'select'
      ? `<label>${esc(f.label)}</label><select name="${f.name}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : f.type === 'note' ? `<p class="muted" style="margin-bottom:12px">${esc(f.label)}</p>`
      : `<label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}">`).join('')}
      <div class="row" style="margin-top:6px"><button class="btn ghost" data-x>Cancel</button><button class="btn" data-ok>${esc(okText)}</button></div></div>`;
    const done = v => { m.remove(); res(v); };
    m.onclick = e => { if (e.target === m || e.target.dataset.x !== undefined) done(null); };
    m.querySelector('[data-ok]').onclick = () => done(Object.fromEntries([...m.querySelectorAll('[name]')].map(i => [i.name, i.value.trim()])));
    document.body.appendChild(m);
  });
}

function go(n, p = {}) { view = { n, ...p }; if (n !== 'chat' && ch) { sb.removeChannel(ch); ch = null; } if (n === 'batch') tab = 'members'; draw(); window.scrollTo(0, 0); }
function setTab(t) { tab = t; draw(); }
function setBFilter(f) { bFilter = f; draw(); }

async function draw() {
  try {
    if (view.n === 'profile') return await profileView();
    const R = { schedule: scheduleView, fees: feesView, explore: exploreView, chat: chatView, admin: adminView, teacherProfile: teacherProfileView };
    if (R[view.n]) return await R[view.n]();
    if (view.n === 'newBatch') return newBatchView();
    if (view.n === 'batch') return await batchView();
    return mode === 'teacher' ? await teacherHome() : await studentHome();
  } catch (e) { console.error(e); }
}

/* ---------- teacher dashboard ---------- */
async function teacherHome() {
  const [bs, rq, fs, ms, cs] = await Promise.all([
    q(sb.from('batches').select('*').eq('teacher_id', me.id).order('created_at', { ascending: false })),
    q(sb.from('enroll_requests').select('*,batches(name,default_fee),profiles!student_id(name)').eq('teacher_id', me.id).in('status', ['pending', 'contacted']).order('created_at')),
    q(sb.from('fees').select('amount_due,amount_paid,discount,status').eq('teacher_id', me.id)),
    q(sb.from('batch_members').select('batch_id,status').eq('status', 'active')),
    q(sb.from('class_sessions').select('batch_id,status').eq('teacher_id', me.id).eq('status', 'held'))
  ]);

  const activeB = bs.filter(b => b.status !== 'archived');
  const archivedB = bs.filter(b => b.status === 'archived');
  const list = bFilter === 'active' ? activeB : archivedB;

  const totalStudents = activeB.reduce((sum, b) => sum + (b.member_mode === 'count_only' ? (b.member_count || 0) : ms.filter(m => m.batch_id === b.id).length), 0);
  const collected = fs.reduce((a, f) => a + (+f.amount_paid || 0), 0);
  const due = fs.reduce((a, f) => a + Math.max(0, (+f.amount_due || 0) - (+f.discount || 0) - (+f.amount_paid || 0)), 0);

  shell(`
    <div class="page-head">
      <div><h2>Tuitions &amp; Batches</h2><div class="page-sub">Manage single students, batches, 12-class cycles &amp; archive</div></div>
      <div class="badges">
        <button class="btn ghost" onclick="shareTeacherProfile('${me.id}')">🔗 Share Profile</button>
        <button class="btn ghost" onclick="viewFollowers('${me.id}')">👥 Followers</button>
        <button class="btn" onclick="go('newBatch')">+ New Tuition / Batch</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><div class="lbl">Active Tuitions</div><div class="val">${activeB.length}</div><div class="sub">${archivedB.length} archived saved</div></div>
      <div class="stat"><div class="lbl">Active Students</div><div class="val">${totalStudents}</div><div class="sub">Linked + Named + Count</div></div>
      <div class="stat"><div class="lbl">Total Collected</div><div class="val ok">${taka(collected)}</div><div class="sub">Includes archived history</div></div>
      <div class="stat"><div class="lbl">Total Due</div><div class="val warn">${taka(due)}</div><div class="sub">${rq.length} join request(s)</div></div>
    </div>

    ${rq.length ? `<div class="banner">
      <div><b>${rq.length} Pending Join Request(s)</b><div class="muted">${rq.map(r => `${r.request_type === 'demo' ? '[DEMO] ' : ''}${esc(r.profiles?.name)} → ${esc(r.batches?.name)}`).join(' · ')}</div></div>
      <div class="badges">${rq.map(r => `
        <button class="btn sm ghost" onclick="contactReq('${r.id}','${r.student_id}')">Chat ${esc(r.profiles?.name?.split(' ')[0])}</button>
        <button class="btn sm" onclick="acceptReq('${r.id}',${+r.batches?.default_fee || 0})">Accept</button>
        <button class="btn sm danger" onclick="declineReq('${r.id}')">Decline</button>
      `).join('')}</div>
    </div>` : ''}

    <div class="tabs" style="max-width:260px">
      <button class="${bFilter === 'active' ? 'on' : ''}" onclick="setBFilter('active')">Active (${activeB.length})</button>
      <button class="${bFilter === 'archived' ? 'on' : ''}" onclick="setBFilter('archived')">Archived (${archivedB.length})</button>
    </div>

    <div class="grid2">
      ${list.map(b => {
        const cnt = b.member_mode === 'count_only' ? (b.member_count || 0) : ms.filter(m => m.batch_id === b.id).length;
        const held = cs.filter(c => c.batch_id === b.id).length;
        const pct = b.fee_type === 'cycle_12' ? Math.min(100, Math.round(((held % (b.classes_per_cycle || 12)) / (b.classes_per_cycle || 12)) * 100)) : 0;
        return `<div class="bcard">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div class="badges">${tag(b.type)} ${b.level ? tag(b.level) : ''} ${tag(b.visibility)} ${b.status === 'archived' ? tag('archived') : ''}</div>
              <div style="text-align:right"><b>${taka(b.default_fee)}</b><div class="muted" style="font-size:11px">${b.fee_type === 'cycle_12' ? (b.classes_per_cycle || 12) + '-Class Cycle' : b.fee_type}</div></div>
            </div>
            <h3 style="margin:10px 0 4px;font-size:16px">${esc(b.name)}</h3>
            ${(b.subject_ids || []).length ? `<div class="sub-chips">${b.subject_ids.map(sid => `<span class="sub-chip">${esc(subName(sid) || 'Subject')}</span>`).join('')}</div>` : ''}
            <div class="muted" style="margin-top:6px">${cnt}${b.seat_limit ? '/' + b.seat_limit : ''} ${b.member_mode === 'count_only' ? '(Count-Only)' : 'students'} ${b.location ? '· ' + esc(b.location) : ''}</div>
            ${b.fee_type === 'cycle_12' ? `<div class="prog-wrap"><div class="prog-meta"><span>12-Class Cycle</span><span>${held % (b.classes_per_cycle || 12)} / ${b.classes_per_cycle || 12} held</span></div><div class="prog-bar"><div class="prog-fill" style="width:${Math.max(6, pct)}%"></div></div></div>` : ''}
          </div>
          <div class="bcard-foot">
            <button class="link" onclick="go('batch',{id:'${b.id}'})">Open Manage Panel →</button>
            <button class="link" onclick="openBatchChat('${b.id}')">Batch Chat</button>
          </div>
        </div>`;
      }).join('') || '<div class="card muted">No batches here yet. Click <b>+ New Tuition / Batch</b> to create one.</div>'}
    </div>
  `);
}

function newBatchView() {
  shell(`<button class="back" onclick="go('home')">← Back to Batches</button>
  <div class="card" style="max-width:560px">
    <h2 style="margin-bottom:14px">New Tuition / Batch</h2>
    <label>Batch or Student Name</label><input id="nm" placeholder="e.g., HSC-26 Physics Batch A">
    <div class="row">
      <div><label>Type</label><select id="ty"><option value="batch">Batch</option><option value="single">Single Student</option></select></div>
      <div><label>Class Level</label><select id="lv"><option value="6-8">Class 6–8</option><option value="9-10">Class 9–10 (SSC)</option><option value="hsc" selected>HSC (11–12)</option></select></div>
    </div>
    <div class="row">
      <div><label>Member Mode</label><select id="mm"><option value="linked_or_named">Linked / Named Members</option><option value="count_only">Count-Only (Just Number)</option></select></div>
      <div><label>Fee System</label><select id="ft"><option value="monthly">Monthly</option><option value="cycle_12">Every 12 Held Classes</option><option value="per_class">Per Class</option></select></div>
    </div>
    <div class="row">
      <div><label>Default Fee (৳)</label><input id="fe" type="number" inputmode="numeric" placeholder="2000"></div>
      <div><label>Visibility</label><select id="vi"><option value="private">Private</option><option value="public">Public (Open Enroll)</option></select></div>
    </div>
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
    <label>Room / House / Online Link (Optional)</label><input id="lo" placeholder="e.g., Road 4, House 12 or Zoom">
    <button class="btn full" onclick="saveBatch()">Create Tuition / Batch</button>
  </div>`);
  renderNbSubs();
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

async function saveBatch() {
  if (!val('nm')) return toast('Enter a batch or student name', 'bad');
  const mm = val('mm');
  const b = await q(sb.from('batches').insert({
    teacher_id: me.id, name: val('nm'), type: val('ty'), level: val('lv'),
    member_mode: mm, member_count: mm === 'count_only' ? 1 : 0,
    subject_ids: [...nbSelectedSubs], default_fee: +val('fe') || 0, fee_type: val('ft'), visibility: val('vi'), location: [val('lo'), readLocPicker('nb')].filter(Boolean).join(' · ') || null
  }).select().single());
  nbSelectedSubs = []; nbSubQ = ''; toast('Created ' + b.name, 'ok');
  go('batch', { id: b.id });
}

async function batchView() {
  const b = await q(sb.from('batches').select('*').eq('id', view.id).single());
  const body = tab === 'members' ? await membersTab(b) : tab === 'classes' ? await classesTab(b) : await feesTab(b);
  shell(`<button class="back" onclick="go('home')">← Back to Batches</button>
  <div class="card">
    <div class="page-head" style="margin-bottom:4px">
      <div>
        <h2>${esc(b.name)}</h2>
        <div class="badges" style="margin-top:6px">${tag(b.type)} ${b.level ? tag(b.level) : ''} ${tag(b.visibility)} ${tag(b.fee_type)} ${b.status === 'archived' ? tag('archived') : ''}</div>
      </div>
      <div class="badges">
        <button class="btn sm ghost" onclick="openBatchChat('${b.id}')">Batch Chat</button>
        <button class="btn sm ghost" onclick="toggleBatchArchive('${b.id}','${b.status}')">${b.status === 'archived' ? 'Reopen' : 'Archive'}</button>
        <button class="btn sm danger" onclick="deleteBatchPerm('${b.id}')">Delete</button>
      </div>
    </div>
    <div class="tabs">${['members', 'classes', 'fees'].map(t => `<button class="${t === tab ? 'on' : ''}" onclick="setTab('${t}')">${t}</button>`).join('')}</div>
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
    return `<div class="card" style="background:#F8FAFC">
      <div class="row">
        <div><b>Count-Only Mode</b><div class="muted">Expected total: <b>${taka((+b.default_fee || 0) * (+b.member_count || 0))}</b></div></div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px">
          <button class="btn sm ghost" onclick="setCount('${b.id}',${Math.max(0, (+b.member_count || 0) - 1)})">−</button>
          <b style="font-size:20px">${b.member_count || 0}</b>
          <button class="btn sm ghost" onclick="setCount('${b.id}',${(+b.member_count || 0) + 1})">+</button>
        </div>
      </div>
    </div>`;
  }
  const ms = await q(sb.from('batch_members').select('*').eq('batch_id', b.id).eq('status', 'active').order('joined_at'));
  return `<div class="grid2" style="margin-bottom:12px">
    <div class="card" style="margin:0;background:#F0FDF4;border-color:#BBF7D0">
      <label style="color:var(--g)">1. Add Registered Tuitly Student (Direct)</label>
      <div class="row"><input id="stuSearch" placeholder="Search by name or email..." style="margin:0" onkeydown="if(event.key==='Enter')searchRegStudents('${b.id}',${+b.default_fee || 0})"><button class="btn sm" style="flex:0 0 auto" onclick="searchRegStudents('${b.id}',${+b.default_fee || 0})">Search</button></div>
      <div id="stuSearchRes" style="margin-top:8px"></div>
    </div>
    <div class="card" style="margin:0;background:#F8FAFC">
      <label>2. Add Offline Student (By Name + Invite Code)</label>
      <div class="row"><input id="mn" placeholder="Student name"><input id="mp" placeholder="Phone (optional)" inputmode="tel"></div>
      <div class="row"><input id="mf" type="number" inputmode="numeric" placeholder="Fee (blank = ${taka(b.default_fee)})" style="margin:0"><button class="btn sm" style="flex:0 0 auto" onclick="addMember('${b.id}')">+ Add Offline</button></div>
    </div>
  </div>
  <p class="muted" style="margin:6px 0 10px">${ms.length} active student(s). Registered students appear automatically in their app; offline students can join anytime using their Invite Code.</p>
  <div class="grid2">${ms.map(m => {
    const shareWa = m.member_type === 'named' ? wa(m.phone || '', `Assalamu Alaikum! Tuitly-te "${b.name}" batch-e join korar jonno ei Invite Code-ta use koro: ${m.invite_code} (Tuitly -> My Classes -> Join Batch). Link: https://rajansaha1025-oss.github.io/tuitly/`) : '';
    return `<div class="card" style="margin:0">
      <div class="badges"><b>${esc(m.display_name)}</b>${tag(m.member_type)}${b.cr_user_id && m.student_id === b.cr_user_id ? tag('CR', 'cr') : ''}</div>
      <div class="muted" style="margin-top:4px">${esc(m.phone || 'No phone')} · ${taka(m.fee_amount ?? b.default_fee)}${m.member_type === 'named' ? ` · Code: <code>${esc(m.invite_code)}</code>` : ''}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        ${m.member_type === 'named' ? `<button class="btn sm ghost" onclick="copyCode('${esc(m.invite_code)}')">📋 Copy Code</button>` : ''}
        ${shareWa ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(shareWa)}">Share Code</a>` : ''}
        ${m.student_id ? `<button class="link" onclick="setCR('${b.id}','${b.cr_user_id === m.student_id ? '' : m.student_id}')">${b.cr_user_id === m.student_id ? 'Remove CR' : 'Make CR'}</button>` : ''}
        <button class="link" onclick="leaveMember('${m.id}')">Remove (Keep History)</button>
        <button class="link" style="color:var(--bad)" onclick="deleteMemberPerm('${m.id}')">Delete</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}
async function setCount(bid, c) { await q(sb.from('batches').update({ member_count: c }).eq('id', bid)); draw(); }
async function setCR(bid, uid) { await q(sb.from('batches').update({ cr_user_id: uid || null }).eq('id', bid)); toast(uid ? 'CR assigned' : 'CR removed', 'ok'); draw(); }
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
  const { data, error } = await sb.rpc('search_registered_students', { p_q: qStr });
  if (error) { box.innerHTML = ''; return toast('Run Tuitly_V6_Patch.sql in Supabase first', 'bad'); }
  if (!data || !data.length) { box.innerHTML = '<div class="muted">No registered Tuitly user found. Add them as Offline Student instead.</div>'; return; }
  box.innerHTML = data.map(u => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;background:#fff;border:1px solid var(--line);border-radius:8px;margin-bottom:5px">
    <div style="min-width:0"><b style="font-size:13px">${esc(u.name || 'User')}</b><div class="muted" style="font-size:11px">${esc(u.email_hint)} ${u.area ? '· ' + esc(u.area) : ''}</div></div>
    <button class="btn sm" onclick="addLinkedStudent('${bid}','${u.id}','${esc(u.name || 'Student')}',${defFee})">+ Add</button>
  </div>`).join('');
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

async function classesTab(b) {
  const [sc, ss, subs] = await Promise.all([
    q(sb.from('schedules').select('*,subjects(name_en)').eq('batch_id', b.id).eq('is_active', true)),
    q(sb.from('class_sessions').select('*,subjects(name_en)').eq('batch_id', b.id).gte('session_date', addDays(-7)).order('session_date').order('start_time').limit(40)),
    q(sb.from('subjects').select('id,name_en,name_bn,level').eq('is_active', true).order('level').order('sort_order'))
  ]);
  return `<div class="card" style="background:#F8FAFC">
    <label>Weekly Routine</label>
    <div class="days">${DAYS.map((d, i) => `<label><input type="checkbox" name="dw" value="${i}">${d}</label>`).join('')}</div>
    <select id="rj"><option value="">Subject (optional)</option>${subs.map(s => `<option value="${s.id}">[${esc(s.level.toUpperCase())}] ${esc(s.name_en)} ${s.name_bn ? '(' + esc(s.name_bn) + ')' : ''}</option>`).join('')}</select>
    <div class="row"><div><label>Start Time</label><input id="rs" type="time"></div><div><label>End Time</label><input id="re" type="time"></div></div>
    <input id="rp" placeholder="Place (home address, room, or online link)" value="${esc(b.location || '')}">
    <button class="btn full" onclick="addRoutine('${b.id}')">Save Routine &amp; Create Next 30 Days</button>
  </div>
  ${sc.map(s => `<div class="muted" style="margin:6px 0"><b>Routine:</b> ${s.days_of_week.map(d => DAYS[d]).join(', ')} · ${hmRange(s.start_time, s.end_time)} · ${esc(s.subjects?.name_en || '')} ${esc(s.place || '')}</div>`).join('')}
  <h3>Upcoming &amp; Recent Classes</h3>
  <div class="grid2">${ss.map(s => `<div class="card" style="margin:0">
    <div class="badges"><b>${fmtDate(s.session_date)}</b>${tag(s.status)}${s.is_makeup ? tag('makeup') : ''}</div>
    <div style="font-weight:700;font-size:13.5px;color:var(--g);margin-top:4px">${hmRange(s.start_time, s.end_time)}</div>
    <div class="muted">${esc(s.subjects?.name_en || 'General')} ${s.place ? '· ' + esc(s.place) : ''}</div>
    <div style="margin-top:8px">
      ${s.status === 'scheduled' ? `<button class="btn sm" onclick="markHeld('${s.id}')">Mark Held</button> <button class="btn sm gold" onclick="markMissed('${s.id}')">Missed / Makeup</button>` : ''}
      ${b.member_mode !== 'count_only' ? `<button class="btn sm ghost" onclick="openAttendance('${s.id}','${b.id}')">Attendance</button>` : ''}
    </div>
  </div>`).join('') || '<p class="muted">No classes yet. Save a routine above.</p>'}</div>`;
}
async function addRoutine(bid) {
  const days = [...document.querySelectorAll('input[name=dw]:checked')].map(x => +x.value);
  if (!days.length || !val('rs')) return toast('Pick days and start time', 'bad');
  const s = await q(sb.from('schedules').insert({ batch_id: bid, teacher_id: me.id, days_of_week: days, subject_id: val('rj') || null, start_time: val('rs'), end_time: val('re') || null, place: val('rp') || null }).select().single());
  const n = await q(sb.rpc('generate_sessions', { p_schedule: s.id, p_from: today(), p_to: addDays(30) }));
  toast(n + ' classes generated for next 30 days!', 'ok'); draw();
}
async function markHeld(id) { await q(sb.from('class_sessions').update({ status: 'held' }).eq('id', id)); toast('Marked Held', 'ok'); draw(); }
async function markMissed(id) {
  const r = await ask('Missed Class Policy', [
    { name: 'p', type: 'select', label: 'What happens to this class?', options: [['makeup', 'Makeup on another date'], ['skip', 'Skip (no makeup)'], ['extend', 'Extend 1 class at end']] },
    { name: 'd', type: 'date', label: 'Makeup Date (for Makeup)', value: addDays(1) },
    { name: 't', type: 'time', label: 'Makeup Time (optional)', value: '' },
    { name: 'rs', label: 'Reason (optional)', placeholder: 'e.g., Heavy rain' }
  ], 'Save & Notify');
  if (!r) return;
  if (r.p === 'makeup' && !r.d) return toast('Pick a makeup date', 'bad');
  await q(sb.rpc('mark_session_missed', { p_session: id, p_policy: r.p, p_reason: r.rs || null, p_date: r.p === 'makeup' ? r.d : null, p_start: r.t || null }));
  toast('Class updated & students notified!', 'ok'); draw();
}
async function openAttendance(sid, bid) {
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

async function feesTab(b) {
  const fs = await q(sb.from('fees').select('*,batch_members(display_name,phone)').eq('batch_id', b.id).order('created_at', { ascending: false }).limit(60));
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const paid = fs.reduce((a, f) => a + +f.amount_paid, 0), due = fs.reduce((a, f) => a + rem(f), 0);
  const period = today().slice(0, 7);
  return `<div class="stats" style="grid-template-columns:1fr 1fr"><div class="stat"><div class="lbl">Collected</div><div class="val ok">${taka(paid)}</div></div><div class="stat"><div class="lbl">Remaining Due</div><div class="val warn">${taka(due)}</div></div></div>
  ${b.fee_type === 'cycle_12' ? '<p class="muted">Fees auto-generate when every 12th class is marked Held.</p>' : `<button class="btn" onclick="genFees('${b.id}','${period}')">+ Generate Fees for ${period}</button>`}
  <h3>Fee Records</h3>
  <div class="grid2">${fs.map(f => {
    const name = f.batch_members?.display_name || 'Whole Batch (Count-Only)';
    const link = f.status !== 'paid' && wa(f.batch_members?.phone, `Assalamu Alaikum, ${name}-er ${f.billing_period} tuition fee ${taka(rem(f))} baki ache. - ${prof.name || 'Teacher'}`);
    return `<div class="card" style="margin:0">
      <div class="badges"><b>${esc(name)}</b>${tag(f.status)}</div>
      <div class="muted" style="margin-top:4px">${esc(f.billing_period)}: <b>${taka(f.amount_paid)}</b> paid of <b>${taka(+f.amount_due - +f.discount)}</b></div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
        ${f.status !== 'paid' ? `<button class="btn sm" onclick="receive('${f.id}',${rem(f)})">Record Payment</button>` : ''}
        ${link ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(link)}">WhatsApp Reminder</a>` : ''}
      </div>
    </div>`;
  }).join('') || '<p class="muted">No fee records yet.</p>'}</div>`;
}
async function genFees(bid, period) {
  const n = await q(sb.rpc('generate_fees', { p_batch: bid, p_period: period }));
  toast(n ? n + ' fee records created' : 'Fees for this month already exist', 'ok'); draw();
}
async function receive(feeId, remaining) {
  const r = await ask('Record Fee Payment', [
    { name: 'a', type: 'number', label: 'Amount Received (৳)', value: remaining },
    { name: 'm', type: 'select', label: 'Payment Method', options: [['cash', 'Cash'], ['bkash', 'bKash'], ['nagad', 'Nagad'], ['bank', 'Bank']] },
    { name: 'tx', label: 'TrxID / Note (optional)', placeholder: 'e.g., BKS928371' }
  ], 'Confirm Payment');
  if (!r || !(+r.a > 0)) return;
  await q(sb.from('fee_payments').insert({ fee_id: feeId, amount: +r.a, method: r.m, trx_id: r.tx || null }));
  toast('Payment recorded!', 'ok'); draw();
}

/* ---------- student, schedule, fees, explore, chat, admin ---------- */
async function studentHome() {
  const ms = await q(sb.from('batch_members').select('id,batches(id,name,location,profiles!teacher_id(name))').eq('student_id', me.id).eq('status', 'active'));
  const bids = ms.map(m => m.batches?.id).filter(Boolean), mids = ms.map(m => m.id);
  const flRows = await q(sb.from('follows').select('teacher_id').eq('student_id', me.id));
  const flIds = flRows.map(x => x.teacher_id);
  const [ss, fs, ns, flBatches] = await Promise.all([
    q(sb.from('class_sessions').select('*,batches(name),subjects(name_en)').in('batch_id', bids.length ? bids : NONE).gte('session_date', today()).lte('session_date', addDays(14)).neq('status', 'cancelled').order('session_date').order('start_time')),
    q(sb.from('fees').select('*,batches(name)').in('member_id', mids.length ? mids : NONE).order('created_at', { ascending: false }).limit(12)),
    q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(8)),
    flIds.length ? q(sb.from('batches').select('*,profiles!teacher_id(name)').in('teacher_id', flIds).eq('visibility', 'public').neq('status', 'archived').order('created_at', { ascending: false }).limit(6)) : Promise.resolve([])
  ]);
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  shell(`
    <div class="page-head"><div><h2>My Classes &amp; Schedule</h2><div class="page-sub">Upcoming classes, tuition fees &amp; teacher updates</div></div></div>
    <div class="card"><label>Have an Invite Code from your teacher?</label>
      <div class="row"><input id="ic" placeholder="Enter 8-char code" style="margin:0"><button class="btn" style="flex:0 0 110px" onclick="joinCode()">Join Batch</button></div>
    </div>
    ${flBatches.length ? `<h3>⭐ New Batches From Teachers You Follow</h3>
    <div class="grid2" style="margin-bottom:14px">${flBatches.map(b => `<div class="card" style="margin:0;border-color:#FDE68A;background:#FFFDF5">
      <div class="badges"><b>${esc(b.name)}</b>${b.level ? tag(b.level) : ''}${tag('Following', 'public')}</div>
      <div class="muted" style="margin-top:4px">By <b style="color:var(--g);cursor:pointer" onclick="go('teacherProfile',{id:'${b.teacher_id}'})">${esc(b.profiles?.name || 'Teacher')}</b> · ${b.default_fee > 0 ? taka(b.default_fee) : 'Negotiable'} ${b.location ? '· 📍 ' + esc(b.location) : ''}</div>
      <div style="margin-top:8px;display:flex;gap:6px"><button class="btn sm" onclick="requestJoin('${b.id}','${b.teacher_id}','enroll')">Request to Join</button><button class="btn sm gold" onclick="requestJoin('${b.id}','${b.teacher_id}','demo')">Free Demo</button><button class="btn sm ghost" onclick="go('teacherProfile',{id:'${b.teacher_id}'})">View Teacher</button></div>
    </div>`).join('')}</div>` : ''}
    <h3>My Batches</h3>
    <div class="grid2">${ms.map(m => `<div class="card" style="margin:0">
      <b>${esc(m.batches?.name)}</b>
      <div class="muted" style="margin-top:3px">Teacher: ${esc(m.batches?.profiles?.name || '')} ${m.batches?.location ? '· ' + esc(m.batches?.location) : ''}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sm ghost" onclick="openBatchChat('${m.batches?.id}')">💬 Batch Chat</button>
        <button class="btn sm danger" onclick="studentLeaveBatch('${m.id}','${esc(m.batches?.name || 'this batch')}')">Leave Batch</button>
      </div>
    </div>`).join('') || '<p class="muted">Not in any batch yet. Use an invite code or Explore teachers.</p>'}</div>
    <h3>Upcoming Classes (Next 14 Days)</h3>
    <div class="grid2">${ss.map(s => `<div class="card" style="margin:0"><div class="badges"><b>${fmtDate(s.session_date)}</b>${tag(s.status)}</div><div style="font-weight:700;color:var(--g);font-size:13.5px;margin-top:4px">${hmRange(s.start_time, s.end_time)}</div><div class="muted">${esc(s.batches?.name)} · ${esc(s.subjects?.name_en || '')}</div></div>`).join('') || '<p class="muted">No upcoming classes.</p>'}</div>
    <h3>My Fees</h3>
    <div class="grid2">${fs.map(f => `<div class="card" style="margin:0"><div class="badges"><b>${esc(f.batches?.name)}</b>${tag(f.status)}</div><div class="muted" style="margin-top:4px">${esc(f.billing_period)}: <b>${taka(rem(f))}</b> due</div></div>`).join('') || '<p class="muted">No fee records yet.</p>'}</div>
    ${ns.length ? `<h3>Notifications</h3><div class="grid2">${ns.map(n => `<div class="card" style="margin:0"><b>${esc(n.title)}</b><div class="muted">${esc(n.body)}</div></div>`).join('')}</div>` : ''}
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

async function scheduleView() {
  const ss = await q(sb.from('class_sessions').select('*,batches(name),subjects(name_en)').eq('teacher_id', me.id).gte('session_date', addDays(-3)).lte('session_date', addDays(14)).order('session_date').order('start_time'));
  shell(`<div class="page-head"><div><h2>Schedule &amp; Makeup</h2><div class="page-sub">All batches for the next 14 days</div></div></div>
  <div class="grid2">${ss.map(s => `<div class="card" style="margin:0">
    <div class="badges"><b>${fmtDate(s.session_date)}</b>${tag(s.status)}${s.is_makeup ? tag('makeup') : ''}</div>
    <div style="font-weight:700;color:var(--g);font-size:13.5px;margin-top:4px">${hmRange(s.start_time, s.end_time)}</div>
    <div class="muted">${esc(s.batches?.name)} · ${esc(s.subjects?.name_en || 'General')} ${s.place ? '· ' + esc(s.place) : ''}</div>
    ${s.status === 'scheduled' ? `<div style="margin-top:8px"><button class="btn sm" onclick="markHeld('${s.id}')">Mark Held</button> <button class="btn sm gold" onclick="markMissed('${s.id}')">Missed / Makeup</button></div>` : ''}
  </div>`).join('') || '<div class="card muted">No scheduled classes yet.</div>'}</div>`);
}

async function feesView() {
  const fs = await q(sb.from('fees').select('*,batches(name),batch_members(display_name,phone)').eq('teacher_id', me.id).order('created_at', { ascending: false }).limit(100));
  const rem = f => Math.max(0, +f.amount_due - +f.discount - +f.amount_paid);
  const open = fs.filter(f => f.status !== 'paid');
  shell(`<div class="page-head"><div><h2>Fee Ledger &amp; Total Income</h2><div class="page-sub">Real-time collection summary &amp; WhatsApp due reminders</div></div></div>
  <div class="stats" style="grid-template-columns:1fr 1fr">
    <div class="stat"><div class="lbl">Total Collected</div><div class="val ok">${taka(fs.reduce((a, f) => a + +f.amount_paid, 0))}</div></div>
    <div class="stat"><div class="lbl">Total Due (${open.length} unpaid)</div><div class="val bad">${taka(open.reduce((a, f) => a + rem(f), 0))}</div></div>
  </div>
  <h3>Unpaid &amp; Partial</h3>
  <div class="grid2">${open.map(f => {
    const r = rem(f), name = f.batch_members?.display_name || 'Whole Batch';
    const link = wa(f.batch_members?.phone, `Assalamu Alaikum, ${name}-er ${f.billing_period} tuition fee ${taka(r)} baki ache. - ${prof.name || 'Teacher'}`);
    return `<div class="card" style="margin:0"><div class="badges"><b>${esc(name)}</b>${tag(f.status)}</div>
      <div class="muted" style="margin-top:4px">${esc(f.batches?.name)} · ${esc(f.billing_period)} · <b>${taka(r)}</b> due</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" onclick="receive('${f.id}',${r})">Record Payment</button>${link ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(link)}">WhatsApp</a>` : ''}</div></div>`;
  }).join('') || '<div class="card muted">All fees are paid!</div>'}</div>`);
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

  shell(`<div class="page-head"><div><h2>Find Teachers, Students &amp; Batches</h2><div class="page-sub">Search specifically by name, school/varsity, subject, class, or area · Followed teachers appear first</div></div></div>

  <div class="tabs" style="max-width:440px">
    <button class="${exTab === 'teachers' ? 'on' : ''}" onclick="setExTab('teachers')">Teachers (${fTeachers.length})</button>
    <button class="${exTab === 'batches' ? 'on' : ''}" onclick="setExTab('batches')">Open Batches (${fBatches.length})</button>
    <button class="${exTab === 'students' ? 'on' : ''}" onclick="setExTab('students')">Students</button>
  </div>

  <div class="loc-bar">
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
      <input id="exSearch" value="${esc(exQ)}" placeholder="${exTab === 'students' ? 'Search student name, school/college, email...' : 'Search name, varsity, subject, or batch...'}" style="margin:0;min-width:180px" onkeydown="if(event.key==='Enter')applyExSearch()">
      ${exTab === 'students' ? `
        <select onchange="exStuCls=this.value;draw()" style="flex:0 0 130px;margin:0">
          <option value="">All Classes</option>
          ${['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10 (SSC)', 'HSC 1st Year', 'HSC 2nd Year'].map(cl => `<option value="${esc(cl)}" ${exStuCls === cl ? 'selected' : ''}>${esc(cl)}</option>`).join('')}
        </select>
        <select onchange="exStuGrp=this.value;draw()" style="flex:0 0 120px;margin:0">
          <option value="">All Groups</option>
          ${[['general', 'General'], ['science', 'Science'], ['humanities', 'Humanities'], ['business', 'Business']].map(([v, l]) => `<option value="${v}" ${exStuGrp === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      ` : `
        <select onchange="setExLvl(this.value)" style="flex:0 0 115px;margin:0"><option value="all" ${exLvl === 'all' ? 'selected' : ''}>All Class</option><option value="6-8" ${exLvl === '6-8' ? 'selected' : ''}>6–8</option><option value="9-10" ${exLvl === '9-10' ? 'selected' : ''}>9–10</option><option value="hsc" ${exLvl === 'hsc' ? 'selected' : ''}>HSC</option></select>
      `}
      <button class="btn sm" style="flex:0 0 auto" onclick="applyExSearch()">Search</button>
    </div>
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
    <div class="muted" style="margin-top:6px">By <b style="color:var(--g);cursor:pointer" onclick="go('teacherProfile',{id:'${b.teacher_id}'})">${esc(b.profiles?.name)}</b> · ${b.default_fee > 0 ? taka(b.default_fee) : 'Negotiable'} ${b.location ? '· 📍 ' + esc(b.location) : ''}</div>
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
      ${mode === 'teacher' && myBatches.length ? `<button class="btn sm" onclick="quickAddStudentModal('${s.id}','${esc(s.name)}')">+ Add to Batch</button>` : ''}
      <button class="btn sm ghost" onclick="openChat('${s.id}')">💬 Message</button>
    </div>
  </div>`).join('') || '<div class="card muted">No matching students found. (Make sure Tuitly_V9_Patch.sql is run in Supabase SQL Editor!)</div>'}</div>` : ''}`);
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
      <div class="badges">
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
      <div class="muted" style="margin-top:6px">Fee: <b>${b.default_fee > 0 ? taka(b.default_fee) : 'Negotiable'}</b> (${b.fee_type === 'cycle_12' ? '12-Class Cycle' : b.fee_type}) ${b.location ? '· 📍 ' + esc(b.location) : ''}</div>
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

function shareTeacherProfile(tid) {
  const link = location.origin + location.pathname + '?teacher=' + tid;
  if (navigator.share) {
    navigator.share({ title: 'Tuitly Teacher Profile', text: 'Check out this Teacher profile & batches on Tuitly:', url: link }).catch(() => {});
  } else if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(link).then(() => toast('Profile link copied! Share in Facebook/WhatsApp', 'ok'));
  } else {
    toast(link, 'ok');
  }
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
    const other = r => r.user_a === me.id ? r.user_b : r.user_a, ids = rs.filter(r => r.type === 'direct').map(other);
    const nm = Object.fromEntries((ids.length ? await q(sb.from('profiles').select('id,name').in('id', ids)) : []).map(p => [p.id, p.name]));
    return shell(`<div class="page-head"><div><h2>Chat &amp; Notes</h2><div class="page-sub">Batch group chats, 1-to-1 negotiation &amp; private PDF/notes</div></div></div>
      <div class="grid2">${rs.map(r => `<div class="card" style="margin:0;cursor:pointer" onclick="go('chat',{room:'${r.id}'})"><b>${esc(r.type === 'batch' ? (r.batches?.name || 'Batch') + ' (Group)' : nm[other(r)] || 'Direct Chat')}</b><div class="muted">${esc(r.type.toUpperCase())} conversation →</div></div>`).join('') || '<div class="card muted">No chats yet.</div>'}</div>`);
  }
  const id = view.room;
  const rm = await q(sb.from('chat_rooms').select('*,batches(id,name,teacher_id,cr_user_id)').eq('id', id).single());
  const title = rm.type === 'batch' ? rm.batches?.name : (await q(sb.from('profiles').select('name').eq('id', rm.user_a === me.id ? rm.user_b : rm.user_a).single())).name;
  const isRoomAdmin = rm.type === 'batch' && (rm.batches?.teacher_id === me.id || rm.batches?.cr_user_id === me.id);
  const isQuiet = !!rm.only_admins_can_send;
  const canSend = !isQuiet || isRoomAdmin;
  view.isRoomAdmin = isRoomAdmin;
  const anns = rm.batch_id ? await q(sb.from('announcements').select('*').eq('batch_id', rm.batch_id).order('created_at', { ascending: false }).limit(2)) : [];

  shell(`<button class="back" onclick="replyTarget=null;chatTab='all';chatQ='';go('chat')">← All Chats</button>
    <div class="page-head" style="margin-bottom:8px">
      <div><h2>${esc(title)}</h2><div class="page-sub">Private Storage · Text, Voice, Photo, PDF, Word &amp; Notes</div></div>
      <div class="badges">
        ${isRoomAdmin ? `<button class="btn sm ${isQuiet ? 'danger' : 'ghost'}" onclick="toggleQuiet('${id}',${!isQuiet})">${isQuiet ? '🔇 Quiet ON' : '🔊 All Chat'}</button>` : ''}
        ${isRoomAdmin ? `<button class="btn sm gold" onclick="postAnnouncement('${rm.batch_id}','${rm.batches.teacher_id}')">+ Pin Notice</button>` : ''}
      </div>
    </div>
    ${anns.length ? `<div class="banner-pin">${anns.map(a => `<div><b>[${esc(a.type.replace('_', ' ').toUpperCase())}] ${esc(a.title)}:</b> ${esc(a.body || '')}</div>`).join('')}</div>` : ''}
    <div class="chat-tools">
      <div class="chat-tabs">
        ${[['all', 'All'], ['notes', 'Notes/PDF'], ['photos', 'Photos'], ['voice', 'Voice']].map(([k, l]) => `<button type="button" class="${chatTab === k ? 'on' : ''}" onclick="setChatTab('${k}','${id}')">${l}</button>`).join('')}
      </div>
      <input id="chatSearch" value="${esc(chatQ)}" placeholder="Search messages or notes..." oninput="setChatQ(this.value,'${id}')" style="margin:0;max-width:220px;padding:6px 10px;font-size:12.5px">
    </div>
    <div id="msgs" class="msgs"></div>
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
    ${canSend ? `<div class="composer">
      <input type="file" id="cf" hidden accept="*/*" onchange="pickFile('${id}')">
      <button type="button" class="plus" onclick="document.getElementById('cf').click()" title="Attach Photo, PDF, Word, Excel, Notes (max 20MB)">+</button>
      <button type="button" id="micBtn" class="mic-btn" onclick="toggleVoice('${id}')" title="Record Voice Message">🎙️</button>
      <input id="mt" placeholder="Write message, note, or attach any file..." style="margin:0" onkeydown="if(event.key==='Enter')sendMsg('${id}')">
      <button type="button" class="btn" onclick="sendMsg('${id}')">Send</button>
    </div>` : `<div class="quiet-banner">🔇 Quiet Mode is ON — Only Teacher &amp; CR can send messages right now.</div>`}`);
  await loadMsgs(id);
  if (ch) sb.removeChannel(ch);
  ch = sb.channel('room-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'room_id=eq.' + id }, () => loadMsgs(id))
    .subscribe();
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
    const quoteHtml = parent ? `<div class="reply-quote"><b>${esc(parent.profiles?.name || 'User')}:</b> ${esc(parent.file_name || (parent.body || '').slice(0, 70))}</div>` : '';

    let content = esc(m.body);
    if (m.file_url) {
      if (isVoiceFile(m.file_name)) {
        content = `<div style="font-size:11.5px;font-weight:700;margin-bottom:2px">🎙️ Voice Note ${fmtBytes(m.file_size) ? '· ' + fmtBytes(m.file_size) : ''}</div><audio class="msg-audio" controls data-signed-media="${esc(m.file_url)}"></audio>`;
      } else if (m.msg_type === 'image') {
        content = `<img class="msg-img" alt="${esc(m.file_name || 'Photo')}" data-signed-img="${esc(m.file_url)}" onclick="openFile('${esc(m.file_url)}')">`
          + `<div style="font-size:11px;opacity:.8;margin-top:3px">${esc(m.file_name || 'Photo')} ${fmtBytes(m.file_size) ? '· ' + fmtBytes(m.file_size) : ''}</div>`;
      } else {
        const ext = fileExtBadge(m.file_name);
        content = `<button type="button" class="msg-file" onclick="openFile('${esc(m.file_url)}')">
          <span class="file-badge">${esc(ext)}</span>
          <div style="min-width:0;flex:1"><div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.file_name || 'Attachment')}</div>
          <div style="font-size:11px;opacity:.75">${fmtBytes(m.file_size) || 'Tap to open / download'}</div></div>
        </button>`;
      }
    }

    const reacts = m.reactions || {};
    const emojis = ['👍', '❤️', '✅'];
    const reactHtml = emojis.map(em => {
      const arr = Array.isArray(reacts[em]) ? reacts[em] : [];
      const hasMe = arr.includes(me.id);
      return `<button type="button" class="react-btn ${hasMe ? 'mine' : ''}" onclick="reactMsg(${m.id},'${em}','${id}')">${em}${arr.length ? ' ' + arr.length : ''}</button>`;
    }).join('');

    return `${divider}<div class="msg ${mine ? 'me' : ''}">
      <small>${esc(m.profiles?.name || '')}</small>
      ${quoteHtml}
      ${content}
      <div class="msg-meta">
        <span>${fmtMsgTime(m.created_at)}</span>
        <span style="display:flex;gap:8px">
          <button type="button" class="msg-act-link" onclick="setReply(${m.id})">Reply</button>
          ${canDel ? `<button type="button" class="msg-act-link" onclick="deleteMsg(${m.id},'${id}')">Delete</button>` : ''}
        </span>
      </div>
      <div class="msg-actions">${reactHtml}</div>
    </div>`;
  }).join('') || '<p class="muted" style="text-align:center;padding:24px 0">No matching messages or files.</p>';

  el.lastElementChild?.scrollIntoView();
  el.querySelectorAll('[data-signed-img]').forEach(async imgEl => { const u = await getSigned(imgEl.dataset.signedImg); if (u) imgEl.src = u; });
  el.querySelectorAll('[data-signed-media]').forEach(async audEl => { const u = await getSigned(audEl.dataset.signedMedia); if (u) audEl.src = u; });
}

async function loadMsgs(id) {
  roomCacheMsgs = await q(sb.from('messages').select('*,profiles(name)').eq('room_id', id).order('id').limit(200));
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
  const payload = { room_id: id, body };
  if (replyTarget) payload.reply_to_id = replyTarget.id;
  clearReply();
  const { error } = await sb.from('messages').insert(payload);
  if (error) {
    if (error.message.includes('reply_to_id')) { await q(sb.from('messages').insert({ room_id: id, body })); }
    else { toast(error.message, 'bad'); return; }
  }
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
  const f = input.files[0]; if (!f) return;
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

async function openFile(path) {
  const u = await getSigned(path);
  if (!u) return toast('Could not open file', 'bad');
  window.open(u, '_blank');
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

  shell(`<div class="card" style="max-width:740px">
    <div class="prof-hero">
      <div id="avatarPreview">${avatarHtml(prof.photo_url, prof.name, 'lg')}</div>
      <div style="flex:1;min-width:200px">
        <h2 style="margin:0">${esc(prof.name || 'Your Profile')}</h2>
        <div class="badges" style="margin-top:5px">
          ${(prof.roles || []).map(r => tag(r)).join('')}
          ${tpd?.is_verified ? tag('verified') : ''}
        </div>
        <div class="muted" style="margin-top:4px">📍 ${esc(prof.area || 'Set your area below')}</div>
      </div>
      <div>
        <input type="file" id="avFile" accept="image/*" hidden onchange="uploadAvatar()">
        <button type="button" class="btn sm ghost" onclick="document.getElementById('avFile').click()">📷 Change Photo</button>
      </div>
    </div>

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
      <div class="sub-picker" style="background:#fff">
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

    <div class="row" style="flex-wrap:wrap">
      <button class="btn" onclick="saveProfile()">💾 Save Full Profile</button>
      <button class="btn gold" onclick="enableMobilePush()">🔔 ${('Notification' in window && Notification.permission === 'granted') ? 'Mobile Push Active' : 'Enable Mobile Push'}</button>
    </div>
    <div class="row" style="margin-top:8px">
      ${tp && sp ? '' : `<button class="btn ghost" onclick="chooseRole('${other}',true)">Also Enable ${other.toUpperCase()} Mode</button>`}
      <button class="btn danger" onclick="signOut()">Sign Out</button>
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
  const f = document.getElementById('avFile')?.files[0]; if (!f) return;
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
      free_slots: val('t_slots') || '',
      bio: val('tb') || null,
      show_phone_public: !!document.getElementById('tpub')?.checked
    }).eq('user_id', me.id);
    if (error) return toast('Run Tuitly_V7_Profile_Patch.sql in Supabase first: ' + error.message, 'bad');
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
    q(sb.from('profiles').select('id,name,roles,status,teacher_profiles(is_verified)').order('created_at', { ascending: false }).limit(60)),
    q(sb.from('reports').select('*').eq('status', 'open').order('created_at')),
    q(sb.from('platform_settings').select('*').eq('id', 1).single())
  ]);
  shell(`<div class="page-head"><div><h2>Developer Super-Admin</h2><div class="page-sub">Users, teacher verification, reports &amp; future commission control</div></div></div>
  <div class="card" style="max-width:560px">
    <h3 style="margin-top:0">Future Teacher Commission (Currently ${ps.commission_enabled ? 'ON' : 'OFF'})</h3>
    <div class="row">
      <div><label>Commission Enabled</label><select id="ac_en"><option value="false" ${!ps.commission_enabled ? 'selected' : ''}>OFF (100% Free)</option><option value="true" ${ps.commission_enabled ? 'selected' : ''}>ON</option></select></div>
      <div><label>Commission %</label><input id="ac_pc" type="number" value="${ps.commission_percent}"></div>
    </div>
    <button class="btn sm" onclick="saveSettings()">Save Settings</button>
  </div>
  <h3>Users (${us.length})</h3>
  <div class="grid2">${us.map(u => {
    const t = [].concat(u.teacher_profiles || [])[0], on = u.status === 'active';
    return `<div class="card" style="margin:0"><div class="badges"><b>${esc(u.name)}</b>${tag(u.status)}${t?.is_verified ? tag('verified') : ''}</div>
      <div class="muted" style="margin-top:4px">${esc(u.roles.join(', '))}</div>
      <div style="margin-top:8px"><button class="link" onclick="setUserStatus('${u.id}','${on ? 'suspended' : 'active'}')">${on ? 'Suspend' : 'Activate'}</button>
      ${t ? `<button class="link" onclick="setVerified('${u.id}',${!t.is_verified})">${t.is_verified ? 'Remove Badge' : 'Verify Teacher'}</button>` : ''}</div></div>`;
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
  await q(sb.from('platform_settings').update({ commission_enabled: val('ac_en') === 'true', commission_percent: +val('ac_pc') || 0 }).eq('id', 1));
  toast('Platform settings saved!', 'ok'); draw();
}
async function setUserStatus(id, status) { await q(sb.from('profiles').update({ status }).eq('id', id)); draw(); }
async function setVerified(id, v) { await q(sb.from('teacher_profiles').update({ is_verified: v }).eq('user_id', id)); draw(); }
async function resolveReport(id) { await q(sb.from('reports').update({ status: 'resolved' }).eq('id', id)); draw(); }

Object.assign(window, { go, setTab, setBFilter, chooseRole, switchMode, signOut, saveBatch, toggleBatchArchive, setCount, setCR, addMember, leaveMember, addRoutine, markHeld, markMissed, openAttendance, genFees, receive, joinCode, saveProfile, contactReq, acceptReq, declineReq, openChat, openBatchChat, requestJoin, follow, reportIt, postAnnouncement, sendMsg, pickFile, openFile, saveSettings, setUserStatus, setVerified, resolveReport, openNotifs, setSubLvl, toggleSub, addSubjectAdmin, onDivChange, onDistChange, onAreaChange, detectGPS, setExDiv, setExDist, setExArea, setExLvl, applyExSearch, useMyArea, clearExplore, toggleVoice, stopAndSendVoice, cancelVoice, toggleNbSub, filterNbSubs, setNbSubLvl, setChatTab, setChatQ, setReply, clearReply, deleteMsg, reactMsg, toggleQuiet, enableMobilePush, deleteBatchPerm, copyCode, searchRegStudents, addLinkedStudent, deleteMemberPerm, viewFollowers, toggleTpSub, filterTpSubs, uploadAvatar, studentLeaveBatch, setExTab, quickAddStudentModal, shareTeacherProfile, writeReview });

sb.auth.onAuthStateChange((ev, s) => {
  if (ev === 'SIGNED_OUT') setTimeout(boot, 0);
  else if (ev === 'SIGNED_IN' && s?.user.id !== me?.id) setTimeout(boot, 0);
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
boot();
