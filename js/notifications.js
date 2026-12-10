import { esc, toast, emptyState } from './utils.js';

const TYPE_META = {
  chat: { icon: '💬', bg: '#DBEAFE', fg: '#1D4ED8', cat: 'chat', label: 'Message' },
  schedule: { icon: '📅', bg: '#FEF3C7', fg: '#92400E', cat: 'classes', label: 'Class' },
  fee: { icon: '💳', bg: '#D1FAE5', fg: '#065F46', cat: 'fees', label: 'Fee' },
  enroll: { icon: '🎓', bg: '#E8F3EE', fg: '#1B4332', cat: 'classes', label: 'Tuition' },
  announcement: { icon: '📢', bg: '#F3E8FF', fg: '#6B21A8', cat: 'classes', label: 'Notice' },
  system: { icon: '🔔', bg: '#F1F5F9', fg: '#334155', cat: 'all', label: 'System' }
};

export function notifMeta(type) {
  return TYPE_META[type] || TYPE_META.system;
}

export function isSoundMuted() {
  try { return localStorage.getItem('tuitly_notif_mute') === '1'; } catch (_) { return false; }
}
export function toggleSoundMute() {
  const next = !isSoundMuted();
  try { localStorage.setItem('tuitly_notif_mute', next ? '1' : '0'); } catch (_) {}
  toast(next ? '🔕 Notification sound muted' : '🔊 Notification sound ON', 'ok');
  return next;
}

export function fmtRelTime(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diff < 45) return 'Just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 172800) return 'Yesterday';
  const d = new Date(ts);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export function navigateFromNotif(n, go, mode) {
  if (!n) return;
  if (n.type === 'chat' && n.ref_id) return go('chat', { room: n.ref_id });
  if (n.type === 'fee') return go(mode === 'teacher' ? 'fees' : 'home');
  if (n.type === 'schedule') return go(mode === 'teacher' ? 'schedule' : 'home');
  if ((n.type === 'enroll' || n.type === 'announcement') && n.ref_id) {
    return go(mode === 'teacher' ? 'batch' : 'home', mode === 'teacher' ? { id: n.ref_id } : {});
  }
  go('home');
}

/* ---------- WhatsApp-Style Live Heads-Up Slide-Down Banner ---------- */
export function showHeadsUpBanner(n, onOpen, onQuickReply) {
  document.querySelector('.notif-headsup')?.remove();
  const meta = notifMeta(n.type);
  const canReply = !!(onQuickReply && n.type === 'chat' && n.ref_id);
  const el = document.createElement('div');
  el.className = 'notif-headsup';
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <div class="nh-main">
      <div class="nh-ic" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</div>
      <div class="nh-body">
        <div class="nh-top"><b>${esc(n.title || 'Tuitly Update')}</b><span>now</span></div>
        ${n.body ? `<div class="nh-msg">${esc(n.body)}</div>` : ''}
      </div>
      ${canReply ? `<button type="button" class="nh-reply-toggle" title="Quick Reply">Reply</button>` : ''}
      <button type="button" class="nh-x" aria-label="Dismiss">✕</button>
    </div>
    ${canReply ? `<form class="nh-reply-form" style="display:none">
      <input class="nh-reply-inp" placeholder="Write quick reply…" autocomplete="off">
      <button type="submit" class="btn sm" style="height:34px;padding:0 12px">Send</button>
    </form>` : ''}`;

  let timer = setTimeout(close, 5200);
  function close() {
    clearTimeout(timer);
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  }

  el.onclick = e => {
    if (e.target.closest('.nh-x')) { close(); return; }
    if (e.target.closest('.nh-reply-form')) return;
    const rt = e.target.closest('.nh-reply-toggle');
    if (rt) {
      clearTimeout(timer);
      const form = el.querySelector('.nh-reply-form');
      if (form) {
        form.style.display = 'flex';
        rt.style.display = 'none';
        form.querySelector('.nh-reply-inp')?.focus();
      }
      return;
    }
    close();
    if (onOpen) onOpen(n);
  };

  const form = el.querySelector('.nh-reply-form');
  if (form) {
    form.onsubmit = async e => {
      e.preventDefault();
      const inp = form.querySelector('.nh-reply-inp');
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        await onQuickReply(n.ref_id, txt);
        close();
      } catch (_) {
        if (btn) btn.disabled = false;
      }
    };
  }
  document.body.appendChild(el);
}

/* ---------- Pro Interactive Notification Center Drawer ---------- */
export async function openProNotifCenter({ sb, q, me, mode, go, onReadChange, onEnablePush }) {
  const ns = await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50));
  let list = ns || [];
  let filter = 'all';

  const m = document.createElement('div');
  m.className = 'modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');

  const pushOn = 'Notification' in window && Notification.permission === 'granted';

  const render = () => {
    const unread = list.filter(x => !x.is_read).length;
    const shown = list.filter(x => {
      if (filter === 'unread') return !x.is_read;
      if (filter === 'chat') return x.type === 'chat';
      if (filter === 'classes') return ['schedule', 'enroll', 'announcement'].includes(x.type);
      if (filter === 'fees') return x.type === 'fee';
      return true;
    });
    const muted = isSoundMuted();

    m.innerHTML = `<div class="sheet notif-sheet">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
        <div style="display:flex;align-items:center;gap:8px">
          <h3 style="margin:0">🔔 Notifications</h3>
          ${unread ? `<span class="tag ok">${unread} New</span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:6px">
          <button type="button" class="btn sm ghost" id="nfMute" title="Mute / Unmute Chime">${muted ? '🔕 Muted' : '🔊 Sound'}</button>
          <button type="button" class="link" style="padding:0;font-size:18px" data-close aria-label="Close">✕</button>
        </div>
      </div>

      ${!pushOn ? `<div class="nf-push-bar">
        <div><b style="font-size:12.5px">Lock-screen alerts OFF</b><div class="muted" style="font-size:11.5px">Enable to get alerts even when Tuitly is closed</div></div>
        <button type="button" class="btn sm" id="nfPushBtn">Enable Push</button>
      </div>` : ''}

      <div class="tabs" style="margin:0 0 10px">
        ${[['all', `All (${list.length})`], ['unread', `Unread (${unread})`], ['chat', 'Chat'], ['classes', 'Classes'], ['fees', 'Fees']].map(([k, lbl]) =>
          `<button type="button" class="${filter === k ? 'on' : ''}" data-nf-tab="${k}">${lbl}</button>`
        ).join('')}
      </div>

      <div class="nf-list">
        ${shown.length ? shown.map(n => {
          const meta = notifMeta(n.type);
          return `<div class="nf-item ${n.is_read ? '' : 'unread'}" data-nf-open="${n.id}">
            <div class="nf-ic" style="background:${meta.bg};color:${meta.fg}">${meta.icon}</div>
            <div style="min-width:0;flex:1">
              <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
                <b style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n.title || 'Update')}</b>
                <span class="muted" style="font-size:11px;flex:0 0 auto">${esc(fmtRelTime(n.created_at))}</span>
              </div>
              ${n.body ? `<div class="muted" style="font-size:12.5px;margin-top:2px;line-height:1.4">${esc(n.body)}</div>` : ''}
            </div>
            ${!n.is_read ? '<span class="nf-dot" title="Unread"></span>' : ''}
          </div>`;
        }).join('') : emptyState('🔔', filter === 'unread' ? 'All caught up!' : 'No notifications here', 'Class updates, chat messages, fee receipts & invites will appear here.')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
        ${unread ? `<button type="button" class="btn sm ghost" id="nfMarkAll">✓ Mark All Read</button>` : '<span></span>'}
        <button type="button" class="btn sm" data-close>Close</button>
      </div>
    </div>`;

    m.querySelector('#nfMute').onclick = () => { toggleSoundMute(); render(); };
    const pushBtn = m.querySelector('#nfPushBtn');
    if (pushBtn) pushBtn.onclick = async () => { m.remove(); await onEnablePush(); };
    const markAllBtn = m.querySelector('#nfMarkAll');
    if (markAllBtn) markAllBtn.onclick = async () => {
      await q(sb.from('notifications').update({ is_read: true }).eq('user_id', me.id).eq('is_read', false));
      list = list.map(x => ({ ...x, is_read: true }));
      onReadChange(0);
      toast('All notifications marked read', 'ok');
      render();
    };
  };

  m.onclick = async e => {
    if (e.target === m || e.target.closest('[data-close]')) { m.remove(); return; }
    const tabBtn = e.target.closest('[data-nf-tab]');
    if (tabBtn) { filter = tabBtn.dataset.nfTab; render(); return; }
    const item = e.target.closest('[data-nf-open]');
    if (item) {
      const nid = item.dataset.nfOpen;
      const n = list.find(x => String(x.id) === String(nid));
      if (n && !n.is_read) {
        await sb.from('notifications').update({ is_read: true }).eq('id', n.id);
        n.is_read = true;
        onReadChange(list.filter(x => !x.is_read).length);
      }
      m.remove();
      navigateFromNotif(n, go, mode);
    }
  };

  render();
  document.body.appendChild(m);
}
