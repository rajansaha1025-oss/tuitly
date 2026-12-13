import { getLang } from './i18n.js';
import { esc, avatarHtml, toast, emptyState } from './utils.js';
import { fmtRelTime } from './notifications.js';

const SEEN_KEY = 'tuitly_chat_seen_v1';

function readSeenMap() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch (_) { return {}; }
}
export function getLastSeenMsgId(roomId) {
  return Number(readSeenMap()[roomId] || 0);
}
export function markRoomSeen(roomId, msgId) {
  if (!roomId || !msgId) return;
  const map = readSeenMap();
  if (Number(msgId) > Number(map[roomId] || 0)) {
    map[roomId] = Number(msgId);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(map)); } catch (_) {}
  }
}

export function linkifyEscaped(escapedText) {
  if (!escapedText) return '';
  return escapedText.replace(/(https?:\/\/[^\s<>"']+)/g, url => {
    const clean = url.replace(/[.,!?;:]+$/, '');
    const trail = url.slice(clean.length);
    return `<a href="${clean}" target="_blank" rel="noopener noreferrer" class="chat-link">${clean}</a>${trail}`;
  });
}

export function copyChatText(text) {
  if (!text) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => toast('Message copied', 'ok')).catch(() => toast('Copy failed', 'bad'));
  } else {
    toast('Copy not supported on this browser', 'bad');
  }
}

export function scrollToMsg(msgId) {
  const target = document.querySelector(`[data-msg-id="${msgId}"]`);
  if (!target) return toast('Original message is older than loaded history');
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.remove('msg-flash');
  void target.offsetWidth;
  target.classList.add('msg-flash');
}

export function openImageLightbox(url, caption = 'Photo') {
  if (!url) return;
  document.querySelector('.chat-lightbox')?.remove();
  const lb = document.createElement('div');
  lb.className = 'chat-lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = `
    <div class="clb-top">
      <span class="clb-cap">${esc(caption)}</span>
      <div style="display:flex;gap:8px;align-items:center">
        <button type="button" class="btn sm ghost" style="color:#fff;border-color:rgba(255,255,255,.35)" onclick="window.downloadDirectUrl && window.downloadDirectUrl('${esc(url).replace(/'/g, "\'")}','${esc(caption).replace(/'/g, "\'")}')">⬇ Save</button>
        <button type="button" class="btn sm danger" data-clb-close>✕ Close</button>
      </div>
    </div>
    <div class="clb-stage"><img src="${esc(url)}" alt="${esc(caption)}"></div>`;
  lb.onclick = e => {
    if (e.target === lb || e.target.classList.contains('clb-stage') || e.target.closest('[data-clb-close]')) lb.remove();
  };
  document.body.appendChild(lb);
}

export function formatLastMsgPreview(m, meId) {
  if (!m) return 'No messages yet — tap to start';
  const prefix = m.sender_id === meId ? 'You: ' : (m.profiles?.name ? m.profiles.name.split(' ')[0] + ': ' : '');
  if (m.file_url) {
    const isVoice = /^(voice_note_|audio_)/i.test(m.file_name || '') || /\.(webm|ogg|mp3|m4a|wav)$/i.test(m.file_name || '');
    if (isVoice) return prefix + '🎙️ Voice Note';
    if (m.msg_type === 'image') return prefix + '📷 Photo';
    return prefix + '📄 ' + (m.file_name || 'Attachment');
  }
  const body = String(m.body || '');
  if (body.startsWith('[TUITLY_INVITE|')) return prefix + '🎓 Tuition Invitation';
  return prefix + (body.length > 52 ? body.slice(0, 52) + '…' : body);
}

export const TEACHER_QUICK_REPLIES = [
  'Class starts in 15 mins ⏰',
  'Please bring your homework 📚',
  'Class notes uploaded 📄',
  'Today class is postponed 📅'
];

export function renderProChatInbox({ rs, profMap, latestByRoom, me, filter = 'all', query = '' }) {
  const otherId = r => (r.user_a === me.id ? r.user_b : r.user_a);
  const qLower = query.trim().toLowerCase();

  const enriched = rs.map(r => {
    const last = latestByRoom[r.id] || null;
    const isGroup = r.type === 'batch';
    const otherProf = !isGroup ? profMap[otherId(r)] : null;
    const title = isGroup ? (r.batches?.name || 'Batch Group') : (otherProf?.name || 'Direct Chat');
    const seenId = getLastSeenMsgId(r.id);
    const hasUnread = !!(last && last.sender_id !== me.id && Number(last.id) > seenId);
    const sortTs = last?.created_at ? new Date(last.created_at).getTime() : new Date(r.created_at || 0).getTime();
    return { r, last, isGroup, otherProf, title, hasUnread, sortTs };
  }).sort((a, b) => b.sortTs - a.sortTs);

  const filtered = enriched.filter(x => {
    if (filter === 'batch' && !x.isGroup) return false;
    if (filter === 'direct' && x.isGroup) return false;
    if (qLower) {
      const hay = (x.title + ' ' + (x.last?.body || '') + ' ' + (x.last?.file_name || '')).toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const grpCount = enriched.filter(x => x.isGroup).length;
  const dmCount = enriched.length - grpCount;
  const unreadRooms = enriched.filter(x => x.hasUnread).length;

  return `
    <div class="page-head" style="margin-bottom:10px">
      <div>
        <h2>${getLang() === 'bn' ? 'চ্যাট ও নোট' : 'Chat &amp; Notes'} ${unreadRooms ? `<span class="tag ok" style="vertical-align:middle;font-size:11px">${unreadRooms} Unread</span>` : ''}</h2>
        
      </div>
    </div>
    <div class="chat-inbox-bar">
      <div class="tabs" style="margin:0">
        ${[['all', `All (${enriched.length})`], ['batch', `Groups (${grpCount})`], ['direct', `Direct (${dmCount})`]].map(([k, lbl]) =>
          `<button type="button" class="${filter === k ? 'on' : ''}" onclick="setInboxFilter('${k}')">${lbl}</button>`
        ).join('')}
      </div>
      <input id="inboxSearch" value="${esc(query)}" placeholder="Search chats..." oninput="setInboxQuery(this.value)" style="margin:0;max-width:220px;padding:7px 11px;font-size:13px">
    </div>
    <div class="chat-inbox-list">
      ${filtered.length ? filtered.map(({ r, last, isGroup, otherProf, title, hasUnread }) => {
        const av = isGroup
          ? `<div class="chat-grp-av" aria-hidden="true">👥</div>`
          : avatarHtml(otherProf?.photo_url, title, 44);
        const preview = formatLastMsgPreview(last, me.id);
        const timeStr = last?.created_at ? fmtRelTime(last.created_at) : '';
        return `<div class="chat-inbox-row ${hasUnread ? 'unread' : ''}" onclick="go('chat',{room:'${r.id}'})">
          ${av}
          <div style="min-width:0;flex:1">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
              <div style="display:flex;align-items:center;gap:6px;min-width:0">
                <b style="font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(title)}</b>
                ${isGroup ? '<span class="tag" style="font-size:10px;padding:1px 6px">Group</span>' : ''}
              </div>
              <span class="muted" style="font-size:11px;flex:0 0 auto">${esc(timeStr)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:3px">
              <div class="chat-inbox-prev">${esc(preview)}</div>
              ${hasUnread ? '<span class="nf-dot" style="margin:0" title="Unread messages"></span>' : ''}
            </div>
          </div>
        </div>`;
      }).join('') : emptyState('💬', enriched.length ? 'No matching chats' : 'No chats yet', enriched.length ? 'Try a different filter or search keyword.' : 'Open any batch or message a teacher/student from Explore to start chatting.')}
    </div>`;
}
