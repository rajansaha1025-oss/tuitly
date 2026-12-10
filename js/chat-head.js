import { esc, toast } from './utils.js';
import { markRoomSeen, linkifyEscaped } from './chat-pro.js';

let activeHead = null; // { roomId, title, preview, count, sb, q, me, onOpenFull }
let bubbleEl = null;
let popupEl = null;
let inChatView = false;

function initials(name) {
  const parts = String(name || 'Chat').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '💬';
}

function fmtShortTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export function setChatHeadVisibility(isChatPage) {
  inChatView = !!isChatPage;
  if (bubbleEl) bubbleEl.style.display = (inChatView || !activeHead) ? 'none' : 'flex';
  if (inChatView && popupEl) { popupEl.remove(); popupEl = null; }
}

export function clearChatHeadForRoom(roomId) {
  if (activeHead && String(activeHead.roomId) === String(roomId)) {
    activeHead = null;
    if (bubbleEl) { bubbleEl.remove(); bubbleEl = null; }
    if (popupEl) { popupEl.remove(); popupEl = null; }
  }
}

export function pushChatHead({ roomId, title, preview, sb, q, me, onOpenFull }) {
  if (!roomId || !sb || !me) return;
  if (activeHead && String(activeHead.roomId) === String(roomId)) {
    activeHead.count += 1;
    activeHead.preview = preview || activeHead.preview;
    if (title) activeHead.title = title;
  } else {
    activeHead = { roomId, title: title || 'New Message', preview: preview || '', count: 1, sb, q, me, onOpenFull };
  }
  renderBubble();
  if (popupEl && activeHead) refreshPopupMessages();
}

function renderBubble() {
  if (!activeHead) return;
  if (!bubbleEl) {
    bubbleEl = document.createElement('div');
    bubbleEl.className = 'chat-head-bubble';
    bubbleEl.setAttribute('role', 'button');
    bubbleEl.setAttribute('aria-label', 'Open Quick Chat');
    attachDragAndTap(bubbleEl);
    document.body.appendChild(bubbleEl);
  }
  bubbleEl.style.display = inChatView ? 'none' : 'flex';
  bubbleEl.innerHTML = `
    <span class="chb-av">${esc(initials(activeHead.title))}</span>
    ${activeHead.count > 0 ? `<span class="chb-cnt">${activeHead.count > 99 ? '99+' : activeHead.count}</span>` : ''}
    <button type="button" class="chb-x" aria-label="Dismiss chat head" title="Dismiss">×</button>`;
  bubbleEl.classList.remove('chb-pop');
  void bubbleEl.offsetWidth;
  bubbleEl.classList.add('chb-pop');
}

function attachDragAndTap(el) {
  let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, moved = false;
  const onDown = e => {
    if (e.target.closest('.chb-x')) return;
    const pt = e.touches ? e.touches[0] : e;
    const rect = el.getBoundingClientRect();
    sx = pt.clientX; sy = pt.clientY;
    ox = rect.left; oy = rect.top;
    dragging = true; moved = false;
  };
  const onMove = e => {
    if (!dragging) return;
    const pt = e.touches ? e.touches[0] : e;
    const dx = pt.clientX - sx, dy = pt.clientY - sy;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
    if (!moved) return;
    e.preventDefault();
    const maxX = window.innerWidth - el.offsetWidth - 8;
    const maxY = window.innerHeight - el.offsetHeight - 76;
    const nx = Math.max(8, Math.min(maxX, ox + dx));
    const ny = Math.max(64, Math.min(maxY, oy + dy));
    el.style.left = nx + 'px';
    el.style.top = ny + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  };
  const onUp = () => { dragging = false; };

  el.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  el.addEventListener('touchstart', onDown, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);

  el.addEventListener('click', e => {
    if (e.target.closest('.chb-x')) {
      activeHead = null;
      el.remove(); bubbleEl = null;
      if (popupEl) { popupEl.remove(); popupEl = null; }
      return;
    }
    if (moved) return;
    toggleMiniPopup();
  });
}

async function toggleMiniPopup() {
  if (popupEl) { popupEl.remove(); popupEl = null; return; }
  if (!activeHead) return;
  activeHead.count = 0;
  renderBubble();

  popupEl = document.createElement('div');
  popupEl.className = 'chat-head-pop';
  popupEl.setAttribute('role', 'dialog');
  popupEl.setAttribute('aria-label', 'Quick Chat');
  popupEl.innerHTML = `
    <div class="chp-head">
      <div style="min-width:0;flex:1">
        <b style="font-size:14px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(activeHead.title)}</b>
        <span style="font-size:11px;opacity:.85">Quick Chat · Messenger Bubble</span>
      </div>
      <div style="display:flex;gap:6px;align-items:center">
        <button type="button" class="chp-btn" id="chpFull" title="Open Full Chat">↗ Full</button>
        <button type="button" class="chp-btn" id="chpClose" aria-label="Close">✕</button>
      </div>
    </div>
    <div class="chp-msgs" id="chpMsgs"><div class="muted" style="text-align:center;padding:24px 0;font-size:12.5px">Loading messages…</div></div>
    <form class="chp-form" id="chpForm">
      <input id="chpInput" placeholder="Write a quick reply…" autocomplete="off" style="margin:0;flex:1;padding:8px 10px;font-size:13px">
      <button type="submit" class="btn sm" style="height:36px;padding:0 12px">Send</button>
    </form>`;
  document.body.appendChild(popupEl);

  popupEl.querySelector('#chpClose').onclick = () => { popupEl?.remove(); popupEl = null; };
  popupEl.querySelector('#chpFull').onclick = () => {
    const rid = activeHead?.roomId;
    const cb = activeHead?.onOpenFull;
    clearChatHeadForRoom(rid);
    if (cb && rid) cb(rid);
  };
  popupEl.querySelector('#chpForm').onsubmit = async e => {
    e.preventDefault();
    const inp = popupEl?.querySelector('#chpInput');
    const txt = (inp?.value || '').trim();
    if (!txt || !activeHead) return;
    inp.value = '';
    const { error } = await activeHead.sb.from('messages').insert({ room_id: activeHead.roomId, body: txt });
    if (error) return toast(error.message, 'bad');
    await refreshPopupMessages();
  };

  await refreshPopupMessages();
  popupEl.querySelector('#chpInput')?.focus();
}

async function refreshPopupMessages() {
  if (!popupEl || !activeHead) return;
  const box = popupEl.querySelector('#chpMsgs');
  if (!box) return;
  const { data } = await activeHead.sb
    .from('messages')
    .select('id,sender_id,body,msg_type,file_url,file_name,created_at,profiles(name)')
    .eq('room_id', activeHead.roomId)
    .order('id', { ascending: false })
    .limit(15);
  const rows = (data || []).reverse();
  if (rows.length) markRoomSeen(activeHead.roomId, rows[rows.length - 1].id);
  box.innerHTML = rows.length ? rows.map(m => {
    const mine = m.sender_id === activeHead.me.id;
    let bodyHtml = '';
    if (m.file_url) {
      bodyHtml = m.msg_type === 'image' ? '📷 Photo (open Full Chat to view)' : `📎 ${esc(m.file_name || 'Attachment')}`;
    } else if (typeof m.body === 'string' && m.body.startsWith('[TUITLY_INVITE|')) {
      bodyHtml = '🎓 Tuition Invitation (open Full Chat)';
    } else {
      bodyHtml = linkifyEscaped(esc(m.body || '')).replace(/\n/g, '<br>');
    }
    return `<div class="chp-msg ${mine ? 'mine' : ''}">
      ${!mine ? `<div class="chp-who">${esc(m.profiles?.name || 'User')}</div>` : ''}
      <div>${bodyHtml}</div>
      <div class="chp-tm">${fmtShortTime(m.created_at)}</div>
    </div>`;
  }).join('') : '<div class="muted" style="text-align:center;padding:24px 0;font-size:12.5px">No messages yet.</div>';
  box.scrollTop = box.scrollHeight;
}
