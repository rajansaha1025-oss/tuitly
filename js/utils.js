export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// jsq(): safe JS string literal for INSIDE a double-quoted inline handler: onclick="fn(${jsq(x)})".
// esc() alone is NOT safe there (the browser decodes &#39; back to ' before JS runs).
export const jsq = v => esc(JSON.stringify(String(v ?? '')));
export const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const today = () => iso(new Date());
export const addDays = n => iso(new Date(Date.now() + n * 864e5));

export const hm = (t, period = true) => {
  if (!t) return '';
  let [h, m] = String(t).split(':');
  h = +h;
  const p = h < 4 ? 'Rat' : h < 6 ? 'Vhor' : h < 12 ? 'Sokal' : h < 15 ? 'Dupur' : h < 18 ? 'Bikal' : h < 20 ? 'Sondha' : 'Rat';
  return `${h % 12 || 12}:${(m || '00').slice(0, 2)} ${h >= 12 ? 'PM' : 'AM'}` + (period ? ` (${p})` : '');
};
export const hmRange = (s, e) => !s ? '' : (!e ? hm(s, true) : `${hm(s, false)} – ${hm(e, true)}`);
export const fmtDate = d => new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const taka = n => '৳' + Number(n || 0).toLocaleString('en-IN');
export const tag = (s, cls = '') => `<span class="tag ${cls || s}">${esc(s)}</span>`;
export const avatarHtml = (url, name, size = 'sm') => url
  ? `<img class="avatar ${size}" src="${esc(url)}" alt="${esc(name || '')}">`
  : `<span class="avatar ${size}">${esc((name || 'U').trim().slice(0, 1).toUpperCase())}</span>`;

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const NONE = ['00000000-0000-0000-0000-000000000000'];

export const wa = (phone, text) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '88' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
};
export const val = id => (document.getElementById(id)?.value || '').trim();

export function toast(m, tone = '') {
  const e = document.createElement('div');
  e.className = 'toast' + (tone ? ' ' + tone : '');
  e.setAttribute('role', 'status');
  e.setAttribute('aria-live', 'polite');
  e.textContent = m;
  document.body.appendChild(e);
  setTimeout(() => { e.style.opacity = '0'; e.style.transition = 'opacity .25s'; setTimeout(() => e.remove(), 260); }, 3000);
}

export function ask(title, fields, okText = 'Save') {
  return new Promise(res => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="sheet">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
        <h3 style="margin:0">${esc(title)}</h3>
        <button type="button" class="link" style="padding:0;font-size:18px;line-height:1" data-x aria-label="Close">✕</button>
      </div>
      ${fields.map(f => f.type === 'select'
        ? `<label>${esc(f.label)}</label><select name="${f.name}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
        : f.type === 'note' ? `<p class="muted" style="margin:0 0 12px;line-height:1.45">${esc(f.label)}</p>`
        : `<label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}">`).join('')}
      <div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-x>Cancel</button><button type="button" class="btn" data-ok>${esc(okText)}</button></div>
    </div>`;
    let closed = false;
    const onKey = e => { if (e.key === 'Escape') done(null); };
    const done = v => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      m.remove();
      res(v);
    };
    document.addEventListener('keydown', onKey);
    m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) done(null); };
    const okBtn = m.querySelector('[data-ok]');
    const submit = () => {
      okBtn.disabled = true;
      done(Object.fromEntries([...m.querySelectorAll('[name]')].map(i => [i.name, i.value.trim()])));
    };
    okBtn.onclick = submit;
    const inputs = m.querySelectorAll('input[name]');
    if (inputs.length === 1) inputs[0].addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    document.body.appendChild(m);
    const first = m.querySelector('input[name],select[name]');
    if (first) setTimeout(() => first.focus(), 30);
  });
}

export function emptyState(icon, title, sub, ctaHtml = '') {
  return `<div class="empty-box">
    <div class="empty-ic">${icon}</div>
    <div class="empty-ti">${esc(title)}</div>
    <div class="muted" style="max-width:340px;margin:4px auto 0">${esc(sub)}</div>
    ${ctaHtml ? `<div style="margin-top:14px">${ctaHtml}</div>` : ''}
  </div>`;
}

export function skeletonView() {
  return `<div class="skel-wrap" aria-busy="true" aria-label="Loading">
    <div class="skel skel-h"></div>
    <div class="stats"><div class="skel skel-s"></div><div class="skel skel-s"></div><div class="skel skel-s"></div><div class="skel skel-s"></div></div>
    <div class="grid2"><div class="skel skel-c"></div><div class="skel skel-c"></div></div>
  </div>`;
}

export function errorState(msg) {
  return `<div class="empty-box" style="border-color:#FECACA;background:#FEF2F2">
    <div class="empty-ic">⚠️</div>
    <div class="empty-ti" style="color:var(--bad)">Could not load this view</div>
    <div class="muted" style="max-width:360px;margin:4px auto 0">${esc(msg || 'Please check your internet connection and try again.')}</div>
    <div style="margin-top:14px"><button class="btn sm" onclick="retryDraw()">↻ Retry</button></div>
  </div>`;
}
