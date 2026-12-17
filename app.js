/* Colima Control: plain JavaScript, no framework, no build step. */
'use strict';
const meta = n => document.querySelector(`meta[name="${n}"]`).content;
const TOKEN = meta('token'), PROFILE = meta('profile'), IS_REMOTE = meta('remote') === '1';
const $ = s => document.querySelector(s);

/* ───────── DOM helpers ───────── */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k in e && !['list', 'form'].includes(k)) { try { e[k] = v } catch { e.setAttribute(k, v) } }
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
const I = {
  cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.6 9.1 4.7 4.7 0 0 0 7 18.5z"/>',
  k8s: '<path d="M12 2.5l8.5 4.2v9.6L12 21.5l-8.5-5.2V6.7z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 5.5v3.9M12 14.6v3.9M6.2 8.6l3.6 2.1M14.2 13.3l3.6 2.1M6.2 15.4l3.6-2.1M14.2 10.7l3.6-2.1"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  layers: '<path d="M12 2l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 17l9 5 9-5"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v4M12 11.5l-6 5M12 11.5l6 5"/>',
  hammer: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-2.4z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  chip: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M8 6V3M12 6V3M16 6V3M8 21v-3M12 21v-3M16 21v-3M8 10h8v4H8z"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  play: '<path d="M7 4l13 8-13 8z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  restart: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  logs: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  check: '<path d="M5 12l5 5 9-10"/>', alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  eraser: '<path d="M7 21h13M5 15l9-9 5 5-9 9H8z"/>',
  sparkles: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  git: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 8.5v7M18 11.5c0 3-3 4-9.5 5.5"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  compose: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>', pulse: '<path d="M22 12h-4l-3 8L9 4l-3 8H2"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  disk: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18M7 17.5h.01M11 17.5h.01"/>',
  back: '<path d="M15 6l-6 6 6 6"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
function ic(n) { const t = document.createElement('template'); t.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (I[n] || '') + '</svg>'; return t.content.firstChild }
function B(label, fn, o = {}) {
  const b = h('button', { type: 'button', class: o.cls || null, title: o.title || null, 'aria-label': o.title || null, disabled: o.disabled || false });
  if (o.icon) b.append(ic(o.icon));
  if (label) b.append(h('span', {}, label));
  b.addEventListener('click', e => { e.stopPropagation(); fn && fn(b, e) });
  return b;
}
const pill = (text, kind = '') => h('span', { class: 'pill ' + kind }, text);
const card = (title, body, o = {}) => h('section', { class: 'card' }, title ? h('div', { class: 'card-head' }, h('h2', {}, title), o.right || null) : null, o.pad === false ? body : h('div', { class: 'card-body' }, body));
const empty = (icon, title, text, actions) => h('div', { class: 'empty' }, h('div', { class: 'ico' }, ic(icon)), h('b', {}, title), text ? h('p', {}, text) : null, actions ? h('div', { class: 'actions' }, actions) : null);
const pageHead = (title, sub, actions, back) => h('div', { class: 'page-head' }, h('div', {}, back ? h('a', { href: back[0], class: 'muted', style: 'display:inline-flex;align-items:center;gap:4px;font-size:13px;margin-bottom:6px' }, ic('back'), back[1]) : null, h('h1', {}, title), sub ? h('p', {}, sub) : null), actions ? h('div', { class: 'actions' }, actions) : null);
function field(label, input, hint) { return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null) }
function sw(checked, onchange) { const i = h('input', { type: 'checkbox', checked }); i.addEventListener('change', () => onchange(i.checked)); return h('label', { class: 'switch' }, i, h('span')) }
function toggleRow(title, sub, checked, onchange) { return h('div', { class: 'toggle-row' }, h('div', {}, h('b', {}, title), sub ? h('small', {}, sub) : null), sw(checked, onchange)) }
function errorBox(r) { return h('pre', {}, (r && (r.error || r.output || r.message)) || String(r)) }
const fmtMB = v => v == null ? '—' : v >= 1024 ? (v / 1024).toFixed(1) + ' GiB' : Math.round(v) + ' MiB';
const fmtBytes = b => b == null ? '—' : b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
function toNum(v) { if (v == null) return NaN; const m = String(v).trim().match(/^([\d.]+)\s*(%|[kKMGT]?i?B)?/); if (!m) return NaN; const s = { b: 1, kb: 1e3, kib: 1024, mb: 1e6, mib: 1048576, gb: 1e9, gib: 1073741824, tb: 1e12 }[(m[2] || '').toLowerCase()] || 1; return parseFloat(m[1]) * s }

/* ───────── API ───────── */
async function api(path, data) {
  let r;
  try { r = await fetch('/api/' + path, { method: data ? 'POST' : 'GET', headers: { 'X-Control-Token': TOKEN, ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined }) }
  catch (e) { return { ok: false, error: 'Dashboard backend is not reachable. Is Colima Control still running on the Mac?' } }
  let j; try { j = await r.json() } catch { j = { ok: false, error: 'Unexpected response (' + r.status + ')' } }
  if (r.status >= 400 && j.ok === undefined) j.ok = false;
  return j;
}
const call = (action, params = {}) => api('action', { action, ...params });

/* ───────── feedback: progress, toasts, output ───────── */
function progress(on) { const p = $('#progress'); p.className = on ? 'on' : 'done' }
function toast(text, kind = '', o = {}) {
  const t = h('div', { class: 'toast ' + kind }, h('span', {}, text));
  if (o.action) t.append(B(o.action[0], () => { t.remove(); o.action[1]() }));
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 8000 : 4500);
}
const outputs = []; let unread = 0;
function logOutput(title, text, ok) { outputs.unshift({ title, text, ok, time: new Date().toLocaleTimeString() }); outputs.length = Math.min(outputs.length, 30); unread++; updateFoot() }
function openOutput() {
  unread = 0; updateFoot();
  openDrawer({ title: 'Output', sub: 'Results of the commands you ran in this session', tabs: [{ id: 'o', label: 'Recent', render: b => {
    if (!outputs.length) return b.append(empty('logs', 'No output yet', 'Command results appear here.'));
    outputs.forEach(o => b.append(h('div', { class: 'output-item' }, h('div', { class: 'oh' }, pill(o.ok ? 'OK' : 'Failed', o.ok ? '' : 'bad'), h('b', {}, o.title), h('span', { class: 'muted' }, o.time)), h('pre', {}, o.text || '(no output)'))));
  } }] });
}

/* run an action with confirmation, button spinner, toast and refresh */
async function run(action, params = {}, o = {}) {
  if (o.confirm && !(await confirmBox(o.confirm))) return null;
  const b = o.button; if (b) { b.disabled = true; b.classList.add('loading') }
  const label = o.label || action;
  let r; try { r = await call(action, params) } catch (e) { r = { ok: false, error: String(e) } }
  if (b) { b.disabled = false; b.classList.remove('loading') }
  const text = [r.output, r.error].filter(Boolean).join('\n').trim();
  if (text || !r.ok) logOutput(label, text || (r.ok ? 'Done' : 'Failed'), r.ok);
  if (r.ok && typeof r.job === 'string') { trackJob(r.job, label); if (!o.quietJob) toast(label + ' started', '', { action: ['Watch', () => openJob(r.job)] }) }
  else if (r.ok) toast(o.success || label + ' · done', 'ok');
  else toast((r.error || 'Failed').split('\n')[0].slice(0, 180), 'bad', { action: ['Details', openOutput] });
  if (r.ok && o.refresh !== false) await refresh(true);
  if (r.ok && o.after) o.after(r);
  if (['vm-start-current', 'vm-start', 'vm-stop', 'vm-restart'].includes(action)) refreshEngine();
  return r;
}
async function bulk(action, items, label, confirmOpts) {
  if (!items.length) return;
  if (confirmOpts && !(await confirmBox(confirmOpts))) return;
  progress(true); let fails = [];
  for (const it of items) { const r = await call(action, { id: it.id }); if (!r.ok) fails.push(it.name + ': ' + (r.error || 'failed').split('\n')[0]) }
  progress(false);
  if (fails.length) { logOutput(label, fails.join('\n'), false); toast(`${label}: ${items.length - fails.length} of ${items.length} succeeded`, 'bad', { action: ['Details', openOutput] }) }
  else toast(`${label}: ${items.length} done`, 'ok');
  S(route().id).sel = new Set(); refresh(true);
}

/* jobs */
const jobs = {};
function trackJob(id, label) {
  jobs[id] = label; updateFoot();
  const t = setInterval(async () => {
    const r = await call('job-get', { id });
    if (!r.ok) { clearInterval(t); delete jobs[id]; updateFoot(); return }
    const j = r.job;
    if (j.status === 'running') return;
    clearInterval(t); delete jobs[id]; updateFoot();
    logOutput(label + ' · ' + j.status, (j.lines || []).slice(-300).join('\n'), j.status === 'success');
    toast(label + (j.status === 'success' ? ' finished' : ' ' + j.status), j.status === 'success' ? 'ok' : 'bad', { action: ['Output', () => openJob(id)] });
    refresh(true);
  }, 1500);
}
function openJob(id) {
  openDrawer({ title: 'Job output', sub: id.slice(0, 8), tabs: [{ id: 'o', label: 'Output', render: async b => {
    const pre = h('pre', { class: 'tall' }, 'Loading…'), steps = h('ul', { class: 'timeline' }), head = h('div', { style: 'margin-bottom:12px' });
    b.append(head, steps, pre);
    const tick = async () => {
      const r = await call('job-get', { id });
      if (!r.ok) { pre.textContent = 'This job is no longer available (the dashboard was restarted).'; return false }
      const j = r.job, atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30;
      head.replaceChildren(statusPill(j.status), j.workflow ? h('b', { style: 'margin-left:10px' }, j.workflow) : null, j.workflow && j.status === 'running' ? B('Cancel', bb => run('workflow-cancel', { job: id }, { button: bb, label: 'Cancel run', refresh: false }), { cls: 'sm danger', icon: 'x' }) : null);
      head.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:12px';
      steps.replaceChildren(...(j.steps || []).map(s => h('li', {}, h('span', { class: 'chip ' + s.status }, s.title), h('span', { class: 't' }, s.seconds != null ? s.seconds + 's' : s.status))));
      pre.textContent = (j.lines || []).join('\n') || 'Waiting for output…';
      if (atEnd) pre.scrollTop = pre.scrollHeight;
      return j.status === 'running';
    };
    if (await tick()) drawerTimer(async () => { if (!(await tick())) stopDrawerTimers() }, 1000);
  } }] });
}
function statusPill(s) { return pill(s, { success: '', running: 'info', failed: 'bad', cancelled: 'off', warning: 'warn' }[s] ?? 'off') }

/* ───────── modal / confirm ───────── */
function modal({ title, body, fields = null, ok = 'OK', danger = false, cancel = 'Cancel', validate }) {
  return new Promise(res => {
    const scrim = h('div', { class: 'scrim modal-scrim' }), box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
    const inputs = {}, bodyEl = h('div', { class: 'modal-body' }, h('h2', {}, title), body ? (body instanceof Node ? body : h('p', {}, body)) : null);
    const err = h('p', { style: 'color:var(--red);font-size:13px;display:none' });
    (fields || []).forEach(f => {
      let inp;
      if (f.type === 'select') { inp = h('select', {}, f.options.map(o => h('option', { value: o[0] }, o[1]))); inp.value = f.value ?? f.options[0][0] }
      else if (f.type === 'checks') {
        inputs[f.name] = f.options.map(o => [o[0], h('input', { type: 'checkbox', checked: !!o[3] })]);
        bodyEl.append(h('div', { style: 'margin-bottom:8px' }, f.options.map((o, i) => h('label', { class: 'check' }, inputs[f.name][i][1], h('div', {}, o[1], o[2] ? h('small', {}, o[2]) : null)))));
        return;
      } else if (f.type === 'check') { inp = h('input', { type: 'checkbox', checked: !!f.value }); inputs[f.name] = inp; bodyEl.append(h('label', { class: 'check' }, inp, h('div', {}, f.label, f.hint ? h('small', {}, f.hint) : null))); return }
      else inp = h(f.type === 'textarea' ? 'textarea' : 'input', { type: f.type === 'textarea' ? null : (f.type || 'text'), value: f.value ?? '', placeholder: f.placeholder || '', rows: f.rows || null, autocomplete: 'off' });
      inputs[f.name] = inp; bodyEl.append(field(f.label, inp, f.hint));
    });
    bodyEl.append(err);
    const collect = () => { if (!fields) return true; const o = {}; for (const [k, x] of Object.entries(inputs)) o[k] = Array.isArray(x) ? x.filter(([, c]) => c.checked).map(([v]) => v) : x.type === 'checkbox' ? x.checked : x.value.trim(); return o };
    const close = v => { scrim.remove(); box.remove(); document.removeEventListener('keydown', key, true); res(v) };
    const submit = () => { const v = collect(); const msg = validate && validate(v); if (msg) { err.textContent = msg; err.style.display = 'block'; return } close(v) };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null) } else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); submit() } };
    box.append(bodyEl, h('div', { class: 'modal-foot' }, B(cancel, () => close(null)), B(ok, submit, { cls: danger ? 'danger solid' : 'primary' })));
    scrim.onclick = () => close(null);
    document.body.append(scrim, box); document.addEventListener('keydown', key, true);
    (box.querySelector('input:not([type=checkbox]),textarea,select') || box.querySelector('.modal-foot button:last-child')).focus();
  });
}
const confirmBox = o => modal(typeof o === 'string' ? { title: 'Are you sure?', body: o, ok: 'Continue' } : o).then(Boolean);

/* ───────── menu ───────── */
function closeMenu() { document.querySelectorAll('.menu').forEach(m => m.remove()) }
function openMenu(anchor, items) {
  closeMenu();
  const m = h('div', { class: 'menu', role: 'menu' });
  items.filter(Boolean).forEach(it => m.append(it === '-' ? h('hr') : B(it.label, () => { closeMenu(); it.fn() }, { cls: it.danger ? 'danger' : '', icon: it.icon, disabled: it.disabled })));
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8)) + 'px';
  m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8)) + 'px';
  setTimeout(() => document.addEventListener('click', closeMenu, { once: true }));
}
const moreBtn = items => B('', b => openMenu(b, typeof items === 'function' ? items() : items), { cls: 'ghost sm icon', icon: 'more', title: 'More actions' });

/* ───────── drawer ───────── */
let drawer = null;
function stopDrawerTimers() { if (drawer) { drawer.timers.forEach(clearInterval); drawer.timers = [] } }
function drawerTimer(fn, ms) { if (drawer) drawer.timers.push(setInterval(fn, ms)) }
function closeDrawer() { if (!drawer) return; stopDrawerTimers(); drawer.el.remove(); drawer.scrim.remove(); drawer = null }
function openDrawer({ title, sub, badge, actions, tabs, tab }) {
  closeDrawer();
  const scrim = h('div', { class: 'scrim' }), body = h('div', { class: 'drawer-body' }), tabBar = h('div', { class: 'tabs' });
  const el = h('aside', { class: 'drawer', role: 'dialog' },
    h('div', { class: 'drawer-head' },
      h('div', { class: 'row' }, h('div', { class: 'tx' }, h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, h('h1', {}, title), badge || null), sub ? h('p', { class: 'muted', style: 'margin-top:3px' }, sub) : null), B('', closeDrawer, { cls: 'ghost icon', icon: 'x', title: 'Close' })),
      actions && actions.length ? h('div', { class: 'actions' }, actions) : h('div', { style: 'height:12px' }),
      tabs.length > 1 ? tabBar : null),
    body);
  scrim.onclick = closeDrawer;
  drawer = { el, scrim, timers: [] };
  const show = id => { stopDrawerTimers(); tabBar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.id === id)); body.replaceChildren(); const t = tabs.find(x => x.id === id) || tabs[0]; Promise.resolve(t.render(body)).catch(e => body.append(errorBox(e))) };
  tabs.forEach(t => { const b = B(t.label, () => show(t.id)); b.dataset.id = t.id; tabBar.append(b) });
  document.body.append(scrim, el); show(tab || tabs[0].id);
}

/* ───────── UI state, tables, toolbars ───────── */
const ui = {};
const S = (k, d = {}) => ui[k] || (ui[k] = { q: '', sel: new Set(), sort: null, dir: 1, ...d });
function searchBox(s, placeholder) {
  const i = h('input', { type: 'search', placeholder, value: s.q, 'aria-label': placeholder });
  i.addEventListener('input', () => { s.q = i.value; s.redraw && s.redraw() });
  return h('div', { class: 'search' }, ic('search'), i);
}
function seg(s, key, opts) {
  const wrap = h('div', { class: 'seg' });
  opts.forEach(([v, label, n]) => { const b = B('', () => { s[key] = v; s.redraw && s.redraw() }); b.append(label, n != null ? h('span', { class: 'n' }, ' ' + n) : ''); if (s[key] === v) b.classList.add('on'); b.dataset.v = v; wrap.append(b) });
  return wrap;
}
function tabs(s, list, base) {
  const t = h('div', { class: 'tabs' });
  list.forEach(([id, label]) => { const b = B(label, () => { s.tab = id; base ? go(base + '/' + id) : refresh() }); if (s.tab === id) b.classList.add('on'); t.append(b) });
  return t;
}
/* dataTable: columns [{key,label,render,sort,cls}] */
function dataTable(s, rows, columns, o = {}) {
  const wrap = h('div');
  const draw = () => {
    const q = (s.q || '').toLowerCase();
    let list = rows.filter(r => (!o.filter || o.filter(r)) && (!q || columns.some(c => String(c.text ? c.text(r) : r[c.key] ?? '').toLowerCase().includes(q))));
    if (s.sort) { const c = columns.find(x => x.key === s.sort); if (c) { const val = c.sort || (r => r[c.key]); list = [...list].sort((a, b) => { const x = val(a), y = val(b), nx = typeof x === 'number' ? x : toNum(x), ny = typeof y === 'number' ? y : toNum(y); return (isFinite(nx) && isFinite(ny) ? nx - ny : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * s.dir }) } }
    const keyOf = o.rowKey || (r => JSON.stringify(r));
    if (o.bulk) { const live = new Set(rows.map(keyOf)); s.sel = new Set([...s.sel].filter(k => live.has(k))) }
    const selected = rows.filter(r => s.sel.has(keyOf(r)));
    const thead = h('tr');
    if (o.bulk) { const all = h('input', { type: 'checkbox', checked: list.length > 0 && list.every(r => s.sel.has(keyOf(r))), 'aria-label': 'Select all' }); all.addEventListener('change', () => { list.forEach(r => all.checked ? s.sel.add(keyOf(r)) : s.sel.delete(keyOf(r))); draw() }); thead.append(h('th', { class: 'sel' }, all)) }
    columns.forEach(c => { const th = h('th', { class: c.nosort ? '' : 'sortable' }, c.label); if (s.sort === c.key) th.append(h('span', { class: 'arrow' }, s.dir > 0 ? '↑' : '↓')); if (!c.nosort) th.onclick = () => { s.dir = s.sort === c.key ? -s.dir : 1; s.sort = c.key; draw() }; thead.append(th) });
    if (o.actions) thead.append(h('th', {}, ''));
    const tbody = h('tbody');
    list.forEach(r => {
      const k = keyOf(r), tr = h('tr', { class: (o.onRow ? 'clickable ' : '') + (s.sel.has(k) ? 'selected' : '') });
      if (o.bulk) { const c = h('input', { type: 'checkbox', checked: s.sel.has(k), 'aria-label': 'Select' }); c.addEventListener('click', e => e.stopPropagation()); c.addEventListener('change', () => { c.checked ? s.sel.add(k) : s.sel.delete(k); draw() }); tr.append(h('td', { class: 'sel' }, c)) }
      columns.forEach(c => tr.append(h('td', { class: c.cls || null }, c.render ? c.render(r) : (r[c.key] ?? '—'))));
      if (o.actions) tr.append(h('td', { class: 'acts' }, o.actions(r)));
      if (o.onRow) tr.addEventListener('click', () => o.onRow(r));
      tbody.append(tr);
    });
    const parts = [];
    if (o.bulk && selected.length) parts.push(h('div', { class: 'bulkbar' }, `${selected.length} selected`, h('span', { class: 'grow' }), o.bulk(selected), B('Clear', () => { s.sel.clear(); draw() }, { cls: 'ghost sm' })));
    parts.push(list.length ? h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, thead), tbody)) : h('div', { class: 'table-wrap' }, empty('search', rows.length ? 'No matches' : (o.emptyTitle || 'Nothing here yet'), rows.length ? 'Try a different search or filter.' : (o.emptyText || ''), rows.length ? null : o.emptyActions)));
    wrap.replaceChildren(...parts);
    if (o.after) o.after(list);
  };
  s.redraw = () => { draw(); if (o.onRedraw) o.onRedraw() };
  draw();
  return wrap;
}

/* ───────── shared bits ───────── */
const cache = { containers: [], workflows: [], projects: [], mem: null, memAt: 0 };
let engine = { ok: null, version: '' };
function setEngine(st) {
  engine = { ok: !!(st && st.docker && st.docker.ok), version: st && st.docker && st.docker.ok ? st.docker.output.trim() : '' };
  const p = $('#enginePill'); p.className = 'pill ' + (engine.ok ? '' : 'bad'); p.textContent = engine.ok ? 'Docker running' : 'Docker stopped';
  const f = $('#footEngine'); f.className = 'dot ' + (engine.ok ? 'ok' : 'bad'); f.textContent = engine.ok ? 'Docker ' + engine.version : 'Docker stopped';
}
async function refreshEngine() { setEngine(await api('status')); memQuick() }
async function memQuick(force) {
  if (!force && cache.mem && Date.now() - cache.memAt < 30000) return cache.mem;
  if (engine.ok === false) { cache.mem = null; $('#footMem').textContent = ''; return null }
  const r = await call('memguard-quick'); cache.memAt = Date.now(); cache.mem = r.ok ? r.vm : null;
  const v = cache.mem; $('#footMem').textContent = v ? `VM memory ${Math.round((v.total_mb - v.available_mb) / v.total_mb * 100)}% used · ${fmtMB(v.available_mb)} free` : '';
  return cache.mem;
}
function updateFoot() {
  const n = Object.keys(jobs).length, f = $('#footJobs');
  f.replaceChildren(n ? B(`${n} running`, () => go('activity/jobs'), { cls: 'foot-btn on' }) : '');
  const o = $('#outputBtn'); o.replaceChildren('Output', unread ? h('span', { class: 'badge', style: 'margin-left:6px' }, unread) : '');
}
function portLinks(ports) {
  const seen = new Set(), out = [];
  for (const m of String(ports || '').matchAll(/(?:0\.0\.0\.0|127\.0\.0\.1|\[::\]|::):(\d+)->(\d+)\/tcp/g)) {
    if (seen.has(m[1])) continue; seen.add(m[1]);
    out.push(h('a', { class: 'portlink', href: `http://${location.hostname}:${m[1]}`, target: '_blank', rel: 'noopener noreferrer', onclick: e => e.stopPropagation(), title: `Open port ${m[1]} (container ${m[2]})` }, m[1] + ' ↗'));
  }
  return out.length ? out : h('span', { class: 'muted' }, '—');
}
function containerState(r) {
  const st = (r.Status || '').toLowerCase(), state = r.State || '';
  if (st.includes('unhealthy')) return pill('Unhealthy', 'bad');
  if (state === 'running') return pill(st.includes('(healthy)') ? 'Healthy' : 'Running');
  if (state === 'restarting') return pill('Restarting', 'warn');
  if (state === 'paused') return pill('Paused', 'warn');
  const code = exitCode(r);
  if (state === 'exited' && code === '137') return pill('Killed · 137', 'warn');
  if (state === 'exited' && crashed(r)) return pill('Crashed · ' + code, 'bad');
  return pill(state ? state[0].toUpperCase() + state.slice(1) : 'Stopped', 'off');
}
// 0 = clean exit; 130/143 = stopped by SIGINT/SIGTERM (docker stop, Ctrl+C); 137 = SIGKILL (OOM, docker kill or stop timeout).
const exitCode = r => (String(r.Status || '').match(/exited \((\d+)\)/i) || [])[1];
const crashed = r => r.State === 'exited' && !['0', '130', '143', '137', undefined].includes(exitCode(r));
const suggestName = img => (String(img).split('/').pop().split(':')[0].replace(/[^a-z0-9_.-]/gi, '-').toLowerCase() || 'my-app');
async function runContainerModal(image = '', volume = '') {
  const vols = await api('volumes');
  const v = await modal({ title: 'Run a container', body: 'Starts a container in the background.', ok: 'Run', fields: [
    { name: 'image', label: 'Image', value: image || 'nginx:alpine' },
    { name: 'name', label: 'Container name', value: suggestName(image || 'nginx') },
    { name: 'port', label: 'Port (optional)', placeholder: '8080:80', hint: 'HOST:CONTAINER. Reachable at 127.0.0.1 on this Mac.' },
    { name: 'volume', label: 'Volume (optional)', type: 'select', value: volume, options: [['', 'None'], ...(vols.rows || []).map(x => [x.Name, x.Name])] },
    { name: 'target', label: 'Mount the volume at', value: '/data' }],
    validate: v => !v.image ? 'Enter an image' : !v.name ? 'Enter a container name' : v.port && !/^\d{1,5}:\d{1,5}$/.test(v.port) ? 'Port looks like 8080:80' : v.volume && !/^\/[\w./-]*$/.test(v.target) ? 'Mount path looks like /data' : null });
  if (v) run('run', { id: v.image, name: v.name, port: v.port, volume: v.volume, target: v.target }, { label: 'Run ' + v.image, success: `Started ${v.name}` });
}
async function pullModal() {
  const v = await modal({ title: 'Pull an image', ok: 'Pull', fields: [{ name: 'image', label: 'Image', placeholder: 'postgres:16', hint: 'From Docker Hub or any registry you are logged in to.' }], validate: v => v.image ? null : 'Enter an image name' });
  if (v) run('pull', { id: v.image }, { label: 'Pull ' + v.image, success: 'Pulled ' + v.image });
}
const CLEANUP = [['build-cache', 'Build cache', 'Unused build layers'], ['dangling-images', 'Untagged images', 'Leftovers from rebuilds'], ['unused-images', 'Unused images', 'Images no container uses; pulled again when needed'], ['stopped-containers', 'Stopped containers', 'Their volumes are kept'], ['networks', 'Unused networks', '']];
async function cleanupModal(preset) {
  progress(true); const d = await call('disk-status'); progress(false);
  const df = Object.fromEntries((d.breakdown || []).map(x => [x.Type, x.Reclaimable]));
  const hint = { 'build-cache': df['Build Cache'], 'unused-images': df['Images'], 'stopped-containers': df['Containers'] };
  const all = preset === 'all';
  const v = await modal({ title: 'Clean up', body: 'Pick what to remove. Volumes (your data) and running containers are never touched.', ok: 'Clean up', danger: true, fields: [
    { name: 'cats', type: 'checks', options: CLEANUP.map(([k, l, ds]) => [k, l + (hint[k] && hint[k] !== '0B' ? ` · ${hint[k]}` : ''), ds, all || k === 'build-cache' || k === 'dangling-images']) },
    { name: 'logs', type: 'check', label: 'Container logs' + (d.logs_total ? ` · ${fmtBytes(d.logs_total)}` : ''), hint: 'Empties log files; containers keep running', value: all || d.logs_total > 50e6 },
    { name: 'trim', type: 'check', label: 'Return freed space to macOS', hint: 'Shrinks the disk image on your Mac. Nothing is deleted.', value: true },
    { name: 'reclaim', type: 'check', label: 'Free VM memory', hint: 'Drops caches. Nothing is deleted.', value: true }] });
  if (!v) return;
  run('disk-clean', { categories: v.cats, logs: v.logs, trim: v.trim, reclaim: v.reclaim, approved: true }, { label: 'Clean up' });
}
const returnSpace = b => run('disk-trim', {}, { button: b, label: 'Return space to macOS', after: r => toast(r.message, 'ok'), success: 'Space returned to macOS' });
const freeMemory = b => run('memguard-reclaim', {}, { button: b, label: 'Free VM memory', after: r => { cache.memAt = 0; memQuick(true); toast(r.message || 'Memory freed', 'ok') }, success: 'Memory freed' });

/* ───────── views ───────── */
let viewTimers = [];
const viewTimer = (fn, ms) => viewTimers.push(setInterval(fn, ms));

/* Home */
async function viewHome(root) {
  const [st, vm, sum, ev, wf, sto] = await Promise.all([api('status'), call('vm-info'), call('summary'), call('events-list'), call('workflow-list'), call('storage-status')]);
  const unplugged = (sto.drives || []).filter(d => d.missing);
  setEngine(st);
  const on = engine.ok, info = vm.vm, spec = info ? `${info.cpus} CPU · ${info.memory_gib} GiB RAM · ${info.disk_gib} GiB disk` : 'Not created yet';
  root.append(pageHead('Home', null));
  const startBtn = B('Start Docker', b => run('vm-start-current', {}, { button: b, label: 'Start Docker', success: 'Docker is running' }), { cls: 'primary', icon: 'play' });
  root.append(card(null, h('div', { class: 'hero' }, h('div', { class: 'big' + (on ? '' : ' off') }, ic('box')),
    h('div', { class: 'txt' }, h('h2', {}, on ? 'Docker is running' : 'Docker is stopped'), h('p', {}, on ? `Docker ${engine.version} · Colima "${PROFILE}" · ${spec}` : `Colima "${PROFILE}" · ${spec}. Start it to run containers.`)),
    h('div', { class: 'actions' }, on ? [B('Stop', b => run('vm-stop', {}, { button: b, label: 'Stop Docker', confirm: { title: 'Stop Docker?', body: 'All running containers stop. Images, volumes and settings are kept.', ok: 'Stop Docker', danger: true } }), { icon: 'stop' }),
      moreBtn([{ label: 'Restart Docker', icon: 'restart', fn: () => run('vm-restart', {}, { label: 'Restart Docker', confirm: { title: 'Restart Docker?', body: 'Running containers restart.', ok: 'Restart' } }) }, { label: 'Change CPU / memory…', icon: 'chip', fn: () => go('settings') }])] : startBtn)), { pad: false }));
  if (sto.resume) root.append(card(null, h('div', { class: 'attn', style: 'padding:16px 20px' }, h('div', { class: 'ic bad' }, ic('alert')), h('div', { class: 'tx' }, h('b', {}, `${sto.resume.name} was unplugged while Docker was running`), h('small', {}, `What was running is saved. Plug it back in: Docker restarts${sto.resume.engine ? ', checks its disk' : ''} and starts ${(sto.resume.containers || []).length} container(s) again.`)), B('Resume now', b => run('storage-resume', {}, { button: b, label: 'Resume Docker' }), { cls: 'sm primary' })), { pad: false }));
  if (unplugged.length) root.append(card(null, h('div', { class: 'attn', style: 'padding:16px 20px' }, h('div', { class: 'ic bad' }, ic('disk')), h('div', { class: 'tx' }, h('b', {}, `${unplugged.map(d => d.name).join(', ')} is unplugged`), h('small', {}, 'Docker uses this drive. Plug it back in, or stop using it to start Docker without it.')), B('Open Storage', () => go('settings/storage'), { cls: 'sm' })), { pad: false }));
  if (!on) return;
  const mem = await memQuick(), rows = sum.containers || [];
  cache.containers = rows;
  const reclaimImg = ((sum.disk || []).find(d => d.Type === 'Images') || {}).Reclaimable || '';
  const tile = (label, icon, val, sub, href, cls = '') => { const t = h('button', { type: 'button', class: 'tile ' + cls }, h('span', { class: 'lbl' }, ic(icon), label), h('span', { class: 'val' }, val), h('span', { class: 'sub' }, sub)); t.onclick = () => go(href); return t };
  const memPct = mem ? Math.round((mem.total_mb - mem.available_mb) / mem.total_mb * 100) : null;
  root.append(h('div', { class: 'tiles' },
    tile('Containers', 'box', `${sum.running ?? 0} / ${rows.length}`, 'running', 'containers'),
    tile('Images', 'layers', String(sum.images ?? 0), reclaimImg ? reclaimImg.split(' ')[0] + ' unused' : 'local images', 'images'),
    tile('Docker disk', 'disk', mem && mem.disk ? mem.disk.percent + '%' : '—', mem && mem.disk ? fmtMB(mem.disk.used_mb) + ' of ' + fmtMB(mem.disk.size_mb) : 'unavailable', 'disk', mem && mem.disk && mem.disk.percent > 85 ? 'warn' : ''),
    tile('VM memory', 'chip', memPct != null ? memPct + '%' : '—', mem ? fmtMB(mem.available_mb) + ' free of ' + fmtMB(mem.total_mb) : 'unavailable', 'memory', memPct > 90 ? 'bad' : memPct > 75 ? 'warn' : '')));
  // Needs attention
  const items = [];
  const add = (level, icon, title, sub, acts) => items.push(h('div', { class: 'attn' }, h('div', { class: 'ic ' + level }, ic(icon)), h('div', { class: 'tx' }, h('b', {}, title), sub ? h('small', {}, sub) : null), h('div', { class: 'actions' }, acts || [])));
  if (mem && mem.available_mb < 400) add('bad', 'chip', `VM memory is low: ${fmtMB(mem.available_mb)} free`, 'Containers may be killed soon.', [B('Free memory', freeMemory, { cls: 'sm primary' })]);
  if (mem && !mem.swap_total_mb) add('warn', 'shield', 'No swap safety net', 'If memory runs out, containers are killed instead of slowing down.', [B('Add 2 GiB swap', b => run('memguard-settings', { settings: { swap_mb: 2048 } }, { button: b, label: 'Add swap', success: 'Swap added' }), { cls: 'sm' })]);
  if (mem && mem.disk && mem.disk.percent > 85) add('warn', 'disk', `Docker disk is ${mem.disk.percent}% full`, 'Builds and pulls may fail.', [B('Clean up…', () => cleanupModal(), { cls: 'sm' })]);
  if (sum.mac_free != null && sum.mac_free < 20e9) add(sum.mac_free < 10e9 ? 'bad' : 'warn', 'disk', `Your Mac has only ${fmtBytes(sum.mac_free)} free`, 'Docker\'s disk image lives on your Mac. Clean up and return the space.', [B('Open Disk', () => go('disk'), { cls: 'sm' })]);
  rows.filter(r => /unhealthy/i.test(r.Status)).slice(0, 3).forEach(r => add('bad', 'pulse', `${r.Names} is unhealthy`, r.Status, [B('Diagnose', () => openContainer(r.Names, 'diagnose'), { cls: 'sm' })]));
  rows.filter(crashed).slice(0, 3).forEach(r => add('bad', 'alert', `${r.Names} crashed`, r.Status, [B('Diagnose', () => openContainer(r.Names, 'diagnose'), { cls: 'sm' }), B('Start', b => run('start', { id: r.ID }, { button: b, label: 'Start ' + r.Names }), { cls: 'sm' })]));
  const since = Date.now() - 864e5, ooms = [...new Set((ev.feed || []).filter(e => e.kind === 'oom' && Date.parse(e.time.replace(' ', 'T')) > since).map(e => e.container))];
  ooms.slice(0, 3).forEach(n => add('bad', 'chip', `${n} ran out of memory today`, 'The kernel killed it.', [B('Troubleshoot', () => go('memory/ai'), { cls: 'sm' })]));
  if (toNum(reclaimImg) > 1e9) add('info', 'eraser', `${reclaimImg.split(' ')[0]} of unused images`, 'Free disk space by removing images nothing uses.', [B('Clean up…', () => cleanupModal(), { cls: 'sm' })]);
  if (!items.length) add('good', 'check', 'Everything looks healthy', 'No crashes, memory pressure or full disks.');
  const quick = h('div', { class: 'quick' },
    [['bolt', 'Free memory', 'Drop VM caches now', freeMemory], ['eraser', 'Clean up', 'Remove unused images & cache', cleanupModal], ['play', 'Run a container', 'From any image', () => runContainerModal()],
     ['download', 'Pull an image', 'From a registry', pullModal], ['hammer', 'New build', 'Build & deploy workflow', () => go('builds/new')], ['sparkles', 'Ask Gemini', 'Memory troubleshooting', () => go('memory/ai')]]
      .map(([i, t, s, fn]) => { const b = B('', fn); b.append(ic(i), h('span', {}, t), h('small', {}, s)); return b }));
  root.append(h('div', { class: 'grid2' }, card('Needs attention', items), card('Quick actions', quick)));
  const recent = (ev.feed || []).slice(0, 5), hist = (wf.history || []).slice(0, 4);
  root.append(h('div', { class: 'grid2', style: 'margin-top:16px' },
    card('Recent activity', recent.length ? recent.map(e => activityRow(e)) : h('p', { class: 'muted' }, 'Crashes, restarts and health changes appear here.'), { right: h('a', { href: '#/activity' }, 'See all') }),
    card('Recent builds', hist.length ? hist.map(x => h('div', { class: 'attn' }, h('div', { class: 'ic ' + (x.status === 'success' ? 'good' : x.status === 'failed' ? 'bad' : 'info') }, ic('hammer')), h('div', { class: 'tx' }, h('b', {}, x.workflow), h('small', {}, `${x.status} · ${x.seconds}s · ${x.time}`)), B('Output', () => openJob(x.job), { cls: 'sm ghost' }))) : h('p', { class: 'muted' }, 'Set up a build workflow to build, test and deploy with one click.'), { right: h('a', { href: '#/builds' }, 'Open Builds') })));
}
function activityRow(e) {
  const level = { bad: 'bad', warn: 'warn', good: 'good', off: 'info' }[e.level] || 'info', icon = { oom: 'chip', crash: 'alert', health: 'pulse', heal: 'restart', restart: 'restart', start: 'play', exit: 'stop' }[e.kind] || 'info';
  return h('div', { class: 'attn' }, h('div', { class: 'ic ' + level }, ic(icon)), h('div', { class: 'tx' }, h('b', {}, e.container), h('small', {}, e.message + ' · ' + e.time)), B('Open', () => openContainer(e.container), { cls: 'sm ghost' }));
}

/* Containers */
async function viewContainers(root) {
  const s = S('containers', { filter: 'all', tab: 'containers' });
  root.append(pageHead('Containers', null, [B('Run a container', () => runContainerModal(), { cls: 'primary', icon: 'play' })]));
  root.append(tabs(s, [['containers', 'Containers'], ['networks', 'Networks']]));
  if (s.tab === 'networks') return networksTab(root);
  const r = await call('containers-full');
  if (!r.ok) { root.append(engine.ok === false ? empty('box', 'Docker is stopped', 'Start Docker to see your containers.', [B('Start Docker', b => run('vm-start-current', {}, { button: b, label: 'Start Docker' }), { cls: 'primary', icon: 'play' })]) : errorBox(r)); return }
  const rank = x => x.State === 'running' ? 0 : crashed(x) ? 1 : 2;
  const rows = r.rows.sort((a, b) => rank(a) - rank(b) || a.Names.localeCompare(b.Names)); cache.containers = rows;
  const running = rows.filter(x => x.State === 'running').length;
  const segEl = h('span'), drawSeg = () => segEl.replaceChildren(seg(s, 'filter', [['all', 'All', rows.length], ['running', 'Running', running], ['stopped', 'Stopped', rows.length - running]]));
  drawSeg();
  root.append(h('div', { class: 'toolbar' }, searchBox(s, 'Search containers'), segEl));
  const pct = x => toNum(x.mem_pct);
  root.append(dataTable(s, rows, [
    { key: 'Names', label: 'Name', render: x => h('div', {}, h('div', { class: 'cell-main' }, x.Names), h('div', { class: 'cell-sub' }, x.Image)), text: x => x.Names + ' ' + x.Image },
    { key: 'State', label: 'Status', render: x => h('div', {}, containerState(x), h('div', { class: 'cell-sub' }, x.Status)), text: x => x.Status },
    { key: 'Ports', label: 'Ports', render: x => portLinks(x.Ports), nosort: true },
    { key: 'cpu', label: 'CPU', render: x => x.State === 'running' ? x.cpu || '—' : h('span', { class: 'muted' }, '—') },
    { key: 'mem', label: 'Memory', sort: x => x.State === 'running' ? toNum(x.mem_used) : -1, render: x => x.State === 'running' && x.mem_used ? h('div', {}, h('div', {}, x.mem_used, h('span', { class: 'muted' }, ' / ' + x.mem_limit)), h('div', { class: 'meter' }, h('i', { class: pct(x) > 90 ? 'crit' : pct(x) > 75 ? 'hot' : '', style: `width:${Math.min(100, pct(x) || 0)}%` }))) : h('span', { class: 'muted' }, '—') },
  ], {
    filter: x => s.filter === 'all' || (s.filter === 'running') === (x.State === 'running'),
    rowKey: x => x.ID, onRow: x => openContainer(x.Names), onRedraw: drawSeg,
    emptyTitle: 'No containers yet', emptyText: 'Run one from an image, deploy a project, or start a build.', emptyActions: [B('Run a container', () => runContainerModal(), { cls: 'primary', icon: 'play' })],
    actions: x => [x.State === 'running' ? B('', b => run('stop', { id: x.ID }, { button: b, label: 'Stop ' + x.Names, success: 'Stopped ' + x.Names }), { cls: 'sm icon', icon: 'stop', title: 'Stop' }) : B('', b => run('start', { id: x.ID }, { button: b, label: 'Start ' + x.Names, success: 'Started ' + x.Names }), { cls: 'sm icon', icon: 'play', title: 'Start' }),
      B('', () => openContainer(x.Names, 'logs'), { cls: 'sm icon ghost', icon: 'logs', title: 'Logs' }),
      moreBtn(() => [{ label: 'Restart', icon: 'restart', fn: () => run('restart', { id: x.ID }, { label: 'Restart ' + x.Names }) }, { label: 'Diagnose', icon: 'pulse', fn: () => openContainer(x.Names, 'diagnose') }, { label: 'Inspect', icon: 'eye', fn: () => openContainer(x.Names, 'inspect') }, '-',
        { label: 'Remove', icon: 'trash', danger: true, disabled: x.State === 'running', fn: () => run('remove', { id: x.ID }, { label: 'Remove ' + x.Names, confirm: { title: `Remove ${x.Names}?`, body: 'The container is deleted. Its volumes are kept.', ok: 'Remove', danger: true } }) }])],
    bulk: sel => { const it = sel.map(x => ({ id: x.ID, name: x.Names })); return [B('Start', () => bulk('start', it, 'Start'), { cls: 'sm', icon: 'play' }), B('Stop', () => bulk('stop', it, 'Stop'), { cls: 'sm', icon: 'stop' }), B('Restart', () => bulk('restart', it, 'Restart'), { cls: 'sm', icon: 'restart' }), B('Remove', () => bulk('remove', it, 'Remove', { title: `Remove ${it.length} containers?`, body: 'Running containers are skipped (stop them first). Volumes are kept.', ok: 'Remove', danger: true }), { cls: 'sm danger', icon: 'trash' })] },
  }));
}
async function networksTab(root) {
  const s = S('networks'); const r = await api('networks');
  if (!r.ok) return root.append(errorBox(r));
  root.append(h('div', { class: 'toolbar' }, searchBox(s, 'Search networks')));
  const builtin = ['bridge', 'host', 'none'];
  root.append(dataTable(s, r.rows, [{ key: 'Name', label: 'Name', render: x => h('span', { class: 'cell-main' }, x.Name) }, { key: 'Driver', label: 'Driver' }, { key: 'Scope', label: 'Scope' }, { key: 'ID', label: 'ID', cls: 'mono' }], {
    rowKey: x => x.ID, onRow: x => jsonDrawer('Network ' + x.Name, 'network-inspect', x.ID),
    actions: x => [B('', () => jsonDrawer('Network ' + x.Name, 'network-inspect', x.ID), { cls: 'sm icon ghost', icon: 'eye', title: 'Inspect' }), B('', b => run('network-remove', { id: x.ID }, { button: b, label: 'Remove network ' + x.Name, confirm: { title: `Remove network ${x.Name}?`, ok: 'Remove', danger: true } }), { cls: 'sm icon ghost', icon: 'trash', title: builtin.includes(x.Name) ? 'Built-in network' : 'Remove', disabled: builtin.includes(x.Name) })] }));
}
function jsonDrawer(title, action, id) {
  openDrawer({ title, tabs: [{ id: 'j', label: 'Inspect', render: async b => { const r = await call(action, { id }); let t = r.output || r.error; try { t = JSON.stringify(JSON.parse(t), null, 2) } catch { } b.append(h('pre', { class: 'tall' }, t)) } }] });
}
async function openContainer(name, tab = 'overview') {
  let x = cache.containers.find(c => c.Names === name);
  if (!x) { const r = await api('containers'); x = (r.rows || []).find(c => c.Names === name); if (!x) return toast(`Container ${name} no longer exists`, 'bad') }
  const reopen = t => () => openContainer(name, t);
  const on = x.State === 'running';
  const acts = [on ? B('Stop', b => run('stop', { id: x.ID }, { button: b, label: 'Stop ' + name, after: reopen() }), { icon: 'stop' }) : B('Start', b => run('start', { id: x.ID }, { button: b, label: 'Start ' + name, after: reopen() }), { cls: 'primary', icon: 'play' }),
    B('Restart', b => run('restart', { id: x.ID }, { button: b, label: 'Restart ' + name, after: reopen() }), { icon: 'restart' }),
    !on ? B('Remove', b => run('remove', { id: x.ID }, { button: b, label: 'Remove ' + name, confirm: { title: `Remove ${name}?`, body: 'The container is deleted. Its volumes are kept.', ok: 'Remove', danger: true }, after: closeDrawer }), { cls: 'danger', icon: 'trash' }) : null, h('span', { style: 'display:inline-flex;gap:4px' }, portLinks(x.Ports))].filter(Boolean);
  openDrawer({ title: name, sub: x.Image, badge: containerState(x), actions: acts, tab, tabs: [
    { id: 'overview', label: 'Overview', render: b => {
      const kv = (l, v) => h('div', { class: 'kv' }, h('span', {}, l), h('b', {}, v));
      b.append(h('div', { class: 'kvs' }, kv('Status', x.Status || '—'), kv('Image', x.Image), kv('Container ID', (x.ID || '').slice(0, 12)), kv('Created', x.RunningFor || x.CreatedAt || '—'), kv('CPU', on ? x.cpu || '—' : '—'), kv('Memory', on && x.mem_used ? `${x.mem_used} / ${x.mem_limit}` : '—')));
      if (x.Command) b.append(h('h3', { style: 'margin:18px 0 8px' }, 'Command'), h('pre', {}, x.Command));
      if (x.Mounts) b.append(h('h3', { style: 'margin:18px 0 8px' }, 'Mounts'), h('pre', {}, x.Mounts));
      const lim = h('input', { type: 'number', value: 512, min: 32 });
      b.append(h('h3', { style: 'margin:20px 0 8px' }, 'Memory limit'), h('div', { class: 'actions' }, h('div', { style: 'width:140px' }, lim), h('span', { class: 'muted' }, 'MiB'), B('Apply limit', bb => run('memory-limit', { id: x.ID, mb: lim.value, reserve: 0 }, { button: bb, label: 'Set memory limit', confirm: { title: `Limit ${name} to ${lim.value} MiB?`, body: 'If it needs more, it will be killed. Live limits reset when the container is recreated; add mem_limit in Compose to keep it.', ok: 'Apply' }, refresh: false }))), h('p', { class: 'hint' }, 'A hard limit stops one container from taking all VM memory.'));
    } },
    { id: 'logs', label: 'Logs', render: async b => {
      const pre = h('pre', { class: 'tall' }, 'Loading…'); let follow = false;
      const load = async () => { const r = await call('logs', { id: x.ID }); const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30; pre.textContent = [r.output, r.error].filter(Boolean).join('\n') || 'No log output.'; if (atEnd || pre.dataset.first !== '1') { pre.scrollTop = pre.scrollHeight; pre.dataset.first = '1' } };
      b.append(h('div', { class: 'toolbar' }, B('Refresh', load, { cls: 'sm', icon: 'restart' }), h('label', { class: 'check', style: 'padding:0' }, sw(false, v => { follow = v; stopDrawerTimers(); if (v) drawerTimer(load, 3000) }), h('span', {}, 'Follow')), h('span', { class: 'grow' }), B('Copy', () => navigator.clipboard.writeText(pre.textContent).then(() => toast('Logs copied', 'ok'), () => toast('Copy not allowed here', 'bad')), { cls: 'sm ghost', icon: 'copy' })), pre, h('p', { class: 'hint' }, 'Last 200 lines. Follow refreshes every 3 seconds.'));
      await load();
    } },
    { id: 'inspect', label: 'Inspect', render: async b => { const r = await call('inspect', { id: x.ID }); let t = r.output || r.error; try { t = JSON.stringify(JSON.parse(t), null, 2) } catch { } b.append(h('pre', { class: 'tall' }, t)) } },
    { id: 'diagnose', label: 'Diagnose', render: b => {
      const sel = h('select', {}, h('option', { value: '' }, 'Rules only (instant, private)'), h('option', { value: 'gemini' }, 'Rules + Gemini explanation'), h('option', { value: 'ollama' }, 'Rules + local Ollama'));
      const out = h('div');
      b.append(h('p', { style: 'margin-bottom:12px' }, 'Checks exit codes, OOM kills, restarts, health checks and risky settings.'), h('div', { class: 'actions' }, h('div', { style: 'width:260px' }, sel), B('Analyze', async bb => {
        bb.disabled = true; bb.classList.add('loading');
        const r = await call('diagnose', { id: x.ID, ai: sel.value === 'gemini' ? 'gemini' : sel.value === 'ollama' });
        bb.disabled = false; bb.classList.remove('loading');
        if (!r.ok) return out.replaceChildren(errorBox(r));
        const d = r.diagnostics;
        out.replaceChildren(card('Findings', d.findings.map(f => h('div', { class: 'attn' }, h('div', { class: 'ic ' + (f.code === 'NO_RULE_MATCH' ? 'good' : /OOM|UNHEALTHY|EXIT|LOOP/.test(f.code) ? 'bad' : 'warn') }, ic(f.code === 'NO_RULE_MATCH' ? 'check' : 'alert')), h('div', { class: 'tx' }, h('b', {}, f.code.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase())), h('small', {}, f.message)), f.action === 'start' ? B('Start it', b2 => run('remediate', { id: x.ID, approved: true }, { button: b2, label: 'Start ' + name, after: reopen('overview') }), { cls: 'sm primary' }) : null))),
          d.ai_advice ? card('Explanation', h('pre', {}, d.ai_advice)) : null, d.ai_error ? errorBox({ error: d.ai_error }) : null);
      }, { cls: 'primary', icon: 'pulse' })), h('div', { style: 'margin-top:16px' }, out));
    } }] });
}

/* Images */
async function viewImages(root) {
  const s = S('images', { filter: 'all' });
  root.append(pageHead('Images', null, [B('Clean up…', cleanupModal, { icon: 'eraser' }), B('Pull an image', pullModal, { cls: 'primary', icon: 'download' })]));
  const [im, ps] = await Promise.all([api('images'), api('containers')]);
  if (!im.ok) { root.append(errorBox(im)); return }
  const used = new Set((ps.rows || []).map(c => c.Image));
  const rows = im.rows.map(x => { const ref = x.Repository === '<none>' ? null : x.Repository + ':' + x.Tag; return { ...x, ref, inUse: (ref && (used.has(ref) || (x.Tag === 'latest' && used.has(x.Repository)))) || [...used].some(u => x.ID && u.startsWith(x.ID.replace('sha256:', '').slice(0, 12))) } });
  const n = rows.filter(r => r.inUse).length, segEl = h('span'), drawSeg = () => segEl.replaceChildren(seg(s, 'filter', [['all', 'All', rows.length], ['used', 'In use', n], ['unused', 'Unused', rows.length - n]]));
  drawSeg();
  root.append(h('div', { class: 'toolbar' }, searchBox(s, 'Search images'), segEl));
  root.append(dataTable(s, rows, [
    { key: 'Repository', label: 'Image', render: x => h('div', {}, h('div', { class: 'cell-main' }, x.ref || h('span', { class: 'muted' }, 'Untagged')), h('div', { class: 'cell-sub mono' }, (x.ID || '').replace('sha256:', '').slice(0, 12))), text: x => (x.ref || 'untagged') + ' ' + x.ID },
    { key: 'inUse', label: 'Status', render: x => x.inUse ? pill('In use') : pill('Unused', 'off'), sort: x => x.inUse ? 1 : 0, text: x => x.inUse ? 'in use' : 'unused' },
    { key: 'CreatedSince', label: 'Created' }, { key: 'Size', label: 'Size' }], {
    filter: x => s.filter === 'all' || (s.filter === 'used') === !!x.inUse, rowKey: x => x.ID + (x.ref || ''), onRedraw: drawSeg,
    onRow: x => jsonDrawer(x.ref || 'Untagged image', 'image-inspect', x.ref || x.ID),
    emptyTitle: 'No images yet', emptyText: 'Pull one from a registry or build your own.', emptyActions: [B('Pull an image', pullModal, { cls: 'primary', icon: 'download' })],
    actions: x => [x.ref ? B('Run', () => runContainerModal(x.ref), { cls: 'sm', icon: 'play' }) : null, moreBtn([{ label: 'Inspect', icon: 'eye', fn: () => jsonDrawer(x.ref || 'Image', 'image-inspect', x.ref || x.ID) }, '-', { label: 'Remove', icon: 'trash', danger: true, fn: () => run('image-remove', { id: x.ref || x.ID }, { label: 'Remove image', confirm: { title: `Remove ${x.ref || 'this image'}?`, body: x.inUse ? 'A container uses it, so Docker will refuse until that container is removed.' : 'You can pull or build it again later.', ok: 'Remove', danger: true } }) }])],
    bulk: sel => [B('Remove', () => bulk('image-remove', sel.map(x => ({ id: x.ref || x.ID, name: x.ref || x.ID })), 'Remove images', { title: `Remove ${sel.length} images?`, body: 'Images used by containers are skipped.', ok: 'Remove', danger: true }), { cls: 'sm danger', icon: 'trash' })] }));
}

/* Volumes */
const driveOf = dev => dev && dev.startsWith('/Volumes/') ? dev.split('/')[2] : null;
async function newVolumeModal(preset) {
  const st = await call('storage-status');
  const drives = (st.drives || []).filter(d => d.connected && !d.missing);
  const opts = [['', 'Internal SSD · fast, best for databases'], ...drives.map(d => [d.path, `External · ${d.name} · ${fmtBytes(d.free)} free`])];
  const v = await modal({ title: 'New volume', ok: 'Create', fields: [
    { name: 'name', label: 'Name', placeholder: 'datasets' },
    { name: 'path', label: 'Store it on', type: 'select', options: opts, value: preset || '', hint: drives.length ? 'External drives suit datasets, model files and caches. Keep databases on the internal SSD.' : 'To store large data on an external drive, set it up in Settings → Storage first.' }],
    validate: v => /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(v.name) ? null : 'Use letters, numbers, dot, dash or underscore' });
  if (!v) return;
  if (v.path && /postgres|pg|mysql|maria|mongo|redis|sql|db|database/i.test(v.name) && !(await confirmBox({ title: 'Put a database on the external drive?', body: 'Databases write constantly. On a USB drive they are slow, and unplugging it while Docker runs can corrupt them. The internal SSD is the safer place.', ok: 'Use external anyway' }))) return;
  run('storage-volume-create', { name: v.name, path: v.path }, { label: 'Create volume ' + v.name, success: 'Created ' + v.name });
}
async function viewVolumes(root) {
  const s = S('volumes', { tab: 'volumes' });
  root.append(pageHead('Volumes', 'Volumes hold your containers\' data. Keep databases on the internal SSD; put datasets and models on an external drive.', [B('New volume', () => newVolumeModal(), { cls: 'primary', icon: 'plus' })]));
  root.append(tabs(s, [['volumes', 'Volumes'], ['backups', 'Backups']]));
  const st = await call('storage-status'), devs = st.volumes || {};
  if (s.tab === 'backups') {
    const d = await call('advanced'), snaps = (d.snapshots || []).slice().reverse();
    root.append(h('div', { class: 'toolbar' }, h('span', { class: 'muted' }, 'New backups are saved to ' + (st.backup_dir ? driveOf(st.backup_dir) + ' (external drive)' : 'this Mac')), B('Change', () => go('settings/storage'), { cls: 'sm ghost' })));
    root.append(dataTable(S('backups'), snaps, [{ key: 'volume', label: 'Volume', render: x => h('span', { class: 'cell-main' }, x.volume) }, { key: 'path', label: 'Saved on', render: x => driveOf(x.path) ? pill('External · ' + driveOf(x.path), 'info plain') : pill('This Mac', 'plain') }, { key: 'created', label: 'Created' }, { key: 'bytes', label: 'Size', render: x => fmtBytes(x.bytes) }], {
      rowKey: x => x.id, emptyTitle: 'No backups yet', emptyText: 'Back up a volume from the Volumes tab.',
      actions: x => [B('Restore…', async () => { const v = await modal({ title: 'Restore backup', body: `Restores ${x.volume} (${x.created}) into a NEW volume. Existing volumes are never overwritten.`, ok: 'Restore', fields: [{ name: 'name', label: 'New volume name', value: x.volume + '-restored' }] }); if (v) run('snapshot-restore', { snapshot: x.id, volume: v.name }, { label: 'Restore backup', success: 'Restored into ' + v.name }) }, { cls: 'sm' })] }));
    return;
  }
  const r = await api('volumes'); if (!r.ok) return root.append(errorBox(r));
  root.append(h('div', { class: 'toolbar' }, searchBox(s, 'Search volumes')));
  root.append(dataTable(s, r.rows, [{ key: 'Name', label: 'Name', render: x => h('span', { class: 'cell-main', style: 'overflow-wrap:anywhere' }, x.Name) },
    { key: 'loc', label: 'Location', sort: x => driveOf(devs[x.Name]) || '', render: x => driveOf(devs[x.Name]) ? pill('External · ' + driveOf(devs[x.Name]), 'info plain') : pill('Internal SSD', 'plain'), text: x => driveOf(devs[x.Name]) ? 'external ' + driveOf(devs[x.Name]) : 'internal' }, { key: 'Driver', label: 'Driver' }], {
    rowKey: x => x.Name, onRow: x => jsonDrawer('Volume ' + x.Name, 'volume-inspect', x.Name), emptyTitle: 'No volumes', emptyText: 'Create one, or they appear when containers store data.', emptyActions: [B('New volume', () => newVolumeModal(), { cls: 'primary', icon: 'plus' })],
    actions: x => [B('Back up', b => run('snapshot-create', { volume: x.Name }, { button: b, label: 'Back up ' + x.Name, success: 'Backup created', confirm: { title: `Back up ${x.Name}?`, body: `Stop containers that use this volume first so the backup is consistent.\nSaved to ${st.backup_dir ? driveOf(st.backup_dir) + ' (external drive)' : 'this Mac'}.`, ok: 'Back up' } }), { cls: 'sm', icon: 'download' }),
      moreBtn([{ label: 'Inspect', icon: 'eye', fn: () => jsonDrawer('Volume ' + x.Name, 'volume-inspect', x.Name) }, { label: 'Run a container with it…', icon: 'play', fn: () => runContainerModal('', x.Name) }, '-', { label: 'Delete volume…', icon: 'trash', danger: true, fn: async () => { const v = await modal({ title: 'Delete volume permanently?', body: `All data in ${x.Name} is destroyed${driveOf(devs[x.Name]) ? ' (the files on ' + driveOf(devs[x.Name]) + ' are kept)' : ''}. Back it up first if you might need it.`, ok: 'Delete forever', danger: true, fields: [{ name: 'confirm', label: 'Type the volume name to confirm' }], validate: v => v.confirm === x.Name ? null : 'The name does not match' }); if (v) run('volume-remove', { id: x.Name }, { label: 'Delete volume ' + x.Name }) } }])] }));
}

/* Storage settings */
async function safeDisconnect(d) {
  progress(true); const u = await call('storage-users', { path: d.path }); progress(false);
  const users = u.users || [];
  const ok = await confirmBox({ title: `Safely disconnect ${d.name}?`, body: (users.length ? `Running containers using it: ${users.join(', ')}.\n\n` : 'No running container is using it right now.\n\n') + 'Docker stops completely, then the drive is ejected. Unplug it once it disappears from Finder. Start Docker again when you are ready (plug the drive back in first).', ok: 'Stop Docker & eject', danger: true });
  if (ok) run('storage-eject', { path: d.path }, { label: 'Safely disconnect ' + d.name });
}
async function moveEngineModal(d, e) {
  const cur = Math.round((e.size || 0) / 2 ** 30), suggest = Math.max(cur, Math.min(2000, Math.floor((d.total || 0) * 0.8 / 2 ** 30 / 10) * 10));
  const v = await modal({
    title: `Move Docker's disk to ${d.name}?`, ok: 'Stop Docker & move',
    body: h('div', {}, h('p', {}, `Everything Docker stores moves to ${d.name}: images, containers, volumes and build cache (${fmtBytes(e.allocated || 0)} today). Your Mac gets that space back.`),
      h('p', {}, 'Docker stops, the disk is copied and checked with a checksum, then Docker starts from the drive. The copy on your Mac is deleted only after Docker has started successfully. You can move it back at any time.'),
      h('p', { class: 'hint' }, 'From then on, Docker only starts while the drive is plugged in. If macOS asks whether Colima Control may access files on a removable volume, click Allow; the copy waits for it.')),
    fields: [{ name: 'disk', label: 'Docker disk size (GB)', type: 'number', value: suggest, hint: `How big Docker's disk can grow on the drive. Space is only used as data is written. Now ${cur} GB; it can grow but not shrink. ${d.name} has ${fmtBytes(d.free)} free.` }],
    validate: v => +v.disk >= cur && +v.disk <= 2000 ? null : `Choose ${cur}–2000 GB`
  });
  if (v) run('storage-move-engine', { path: d.path, disk: +v.disk }, { label: `Move Docker's disk to ${d.name}`, success: `Docker now runs from ${d.name}` });
}
function engineCard(r, root) {
  const e = r.engine || {}, mac = r.internal || {}, ext = e.location === 'external', drive = (e.drive || '').split('/').pop();
  const tip = (lvl, icon, t, s, act) => h('div', { class: 'attn' }, h('div', { class: 'ic ' + lvl }, ic(icon)), h('div', { class: 'tx' }, h('b', {}, t), h('small', {}, s)), act || null);
  const rows = [];
  if (r.resume) rows.push(tip('bad', 'alert', `${r.resume.name} was unplugged at ${r.resume.time.slice(11, 16)}`,
    `What was running is saved on this Mac (${(r.resume.containers || []).length} container${(r.resume.containers || []).length === 1 ? '' : 's'}). Plug the drive back in: Docker restarts${r.resume.engine ? ', the disk is checked and repaired' : ''}, and those containers start again.`,
    h('div', { class: 'actions' }, B('Resume now', b => run('storage-resume', {}, { button: b, label: 'Resume Docker' }), { cls: 'sm primary' }), B('Forget', b => run('storage-forget-resume', {}, { button: b, label: 'Forget' }), { cls: 'sm ghost' }))));
  if (e.leftover) rows.push(tip('warn', 'alert', 'A disk move did not finish', 'Docker\'s old disk is still on this Mac. Undo puts Docker back on it.', B('Undo move', b => run('storage-undo-move', {}, { button: b, label: 'Undo disk move', confirm: { title: 'Undo the disk move?', body: 'Docker stops and starts again from the copy on this Mac.', ok: 'Undo' } }), { cls: 'sm' })));
  if (ext) {
    rows.push(tip(e.online ? 'good' : 'bad', 'disk', `On ${drive}${e.online ? '' : ' (not connected)'}`, `Images, containers, volumes and build cache: ${fmtBytes(e.allocated || 0)} used of a ${fmtBytes(e.size || 0)} disk. The Linux system itself (about 1.5 GB) stays on the Mac.`));
    rows.push(tip(r.guard ? 'good' : 'warn', 'shield', r.guard ? 'Eject protection is on' : 'Eject protection is not available',
      r.guard ? 'Ejecting from Finder waits: Docker is stopped cleanly first, then the drive ejects by itself.' : 'Use "Safely disconnect" before unplugging.'));
    rows.push(tip('info', 'pulse', 'If the cable is pulled', 'What was running is saved on this Mac and the VM is stopped at once. Docker writes to the drive every 3 seconds, so at most a few seconds of writes are lost. When the drive is back, the disk is checked and repaired, then everything starts again.'));
    rows.push(toggleRow('Restart everything automatically when the drive is plugged back in', 'Off: wait for you to click Resume', !!r.auto_resume, on => run('storage-auto-resume', { on }, { label: 'Auto-resume', success: on ? 'Auto-resume on' : 'Auto-resume off' })));
    rows.push(h('div', { class: 'actions', style: 'margin-top:12px' }, B('Move back to this Mac…', b => run('storage-move-back', {}, { button: b, label: "Move Docker's disk back", success: 'Docker runs from the internal SSD again', confirm: { title: "Move Docker's disk back to this Mac?", body: `Needs ${fmtBytes(e.allocated || 0)} free on this Mac (${fmtBytes(mac.mac_free || 0)} free now). The copy on ${drive} is deleted once Docker runs from the Mac.`, ok: 'Stop Docker & move back' } }), { cls: 'ghost', icon: 'download' })));
  } else {
    const fit = (r.drives || []).filter(d => !d.missing && /apfs|hfs/.test(d.fs_type || ''));
    rows.push(tip('good', 'chip', 'On this Mac\'s internal SSD', `Images, containers, volumes and build cache: ${fmtBytes(e.allocated || 0)}. ${mac.mac_free ? fmtBytes(mac.mac_free) + ' free on this Mac.' : ''}`));
    if (fit.length) rows.push(h('div', { class: 'actions', style: 'margin-top:12px' }, fit.map(d => B(`Move to ${d.name}…`, () => moveEngineModal(d, e), { cls: 'primary', icon: 'disk' }))),
      h('p', { class: 'hint' }, 'Frees your Mac and lets Docker grow to the size of the drive. A USB drive is slower than the internal SSD.'));
    else if ((r.drives || []).length) rows.push(h('p', { class: 'hint' }, 'To move Docker\'s disk, use an APFS-formatted drive. ExFAT drives are fine for datasets, models and backups below.'));
  }
  root.append(card("Docker's disk", rows));
}
async function storageSettings(root) {
  const r = await call('storage-status'); if (!r.ok) return root.append(errorBox(r));
  engineCard(r, root);
  const drives = r.drives || [];
  if (!drives.length) root.append(card('External drives', empty('disk', 'No external drive found', 'Plug one in; it shows up here automatically.')));
  drives.forEach(d => {
    if (d.missing) return root.append(card(d.name, [tip('bad', 'alert', 'Unplugged', 'Docker is set up to use this drive, so it will not start until you plug it back in.'), h('div', { class: 'actions', style: 'margin-top:12px' }, B('Start Docker without it', b => run('storage-disconnect', { path: d.path }, { button: b, label: 'Remove ' + d.name, confirm: { title: `Stop using ${d.name}?`, body: 'Docker restarts without this drive. Your files on it are kept; containers that need them will not find them until you connect it again.', ok: 'Continue' } }), { cls: 'primary' }))]));
    const usedPct = d.total ? Math.round((d.total - d.free) / d.total * 100) : 0, backupsHere = r.backup_dir && r.backup_dir.startsWith(d.path + '/'), weakFs = /exfat|msdos|ntfs/.test(d.fs_type || '');
    const badge = d.connected ? pill('Used by Docker') : pill('Not used by Docker', 'off');
    const body = [h('p', { style: 'margin-bottom:8px' }, `${d.fs} · ${d.bus || 'external'} · ${fmtBytes(d.free)} free of ${fmtBytes(d.total)}`), h('div', { class: 'membar' }, h('span', { class: 'used', style: `width:${usedPct}%` })),
      weakFs ? h('p', { class: 'hint' }, `${d.fs} works well for datasets, models and backups. Keep databases on the internal SSD.`) : null];
    if (!d.connected) body.push(h('div', { class: 'actions', style: 'margin-top:14px' }, B('Use with Docker', b => run('storage-connect', { path: d.path }, { button: b, label: 'Connect ' + d.name, confirm: { title: `Use ${d.name} with Docker?`, body: 'Docker restarts (about 30 seconds) so containers can store data on this drive. Running containers stop and you can start them again afterwards.\n\nFolders are created on the drive: Colima/volumes, datasets, models and backups.', ok: 'Restart Docker & connect' } }), { cls: 'primary', icon: 'disk' })));
    else body.push(h('div', { class: 'actions', style: 'margin-top:14px' },
      B('New volume here', () => newVolumeModal(d.path), { cls: 'primary', icon: 'plus' }),
      backupsHere ? B('Backups saved here ✓', b => run('storage-backup-dir', { path: '' }, { button: b, label: 'Backups', success: 'Backups now saved on this Mac', confirm: { title: 'Save new backups on this Mac instead?', body: 'Existing backups stay where they are.', ok: 'Switch' } }), { cls: 'ghost' }) : B('Save backups here', b => run('storage-backup-dir', { path: d.path }, { button: b, label: 'Backups', success: 'New backups go to ' + d.name }), { icon: 'download' }),
      B('Safely disconnect…', () => safeDisconnect(d), { cls: 'danger', icon: 'upload' }),
      moreBtn([{ label: 'Stop using with Docker', icon: 'x', fn: () => run('storage-disconnect', { path: d.path }, { label: 'Disconnect ' + d.name, confirm: { title: `Stop using ${d.name} with Docker?`, body: 'Docker restarts without it. Files on the drive are kept.', ok: 'Restart Docker' } }) }])),
      h('p', { class: 'hint' }, 'Use a folder directly: ', h('code', { class: 'mono' }, `-v "${d.path}/Colima/models:/models:ro"`)));
    if (!d.connected) body.push(h('div', { class: 'actions', style: 'margin-top:8px' }, B('Eject', b => run('storage-eject', { path: d.path }, { button: b, label: 'Eject ' + d.name, confirm: { title: `Eject ${d.name}?`, body: 'Docker is stopped first to be safe.', ok: 'Stop Docker & eject', danger: true } }), { cls: 'ghost sm', icon: 'upload' })));
    root.append(card(null, [h('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:10px' }, h('h2', {}, d.name), badge, backupsHere ? pill('Backups', 'info plain') : null), ...body]));
  });
}

/* Builds (workflow builder) */
const STEP_ICON = { 'git-pull': 'git', build: 'hammer', test: 'flask', tag: 'tag', push: 'upload', 'compose-up': 'compose', 'compose-down': 'stop', replace: 'swap', 'wait-http': 'pulse', 'prune-cache': 'eraser', reclaim: 'bolt' };
const STEP_GROUPS = [['Source', ['git-pull']], ['Build', ['build', 'tag', 'push']], ['Test', ['test']], ['Deploy', ['compose-up', 'replace', 'compose-down']], ['Verify', ['wait-http']], ['Maintenance', ['prune-cache', 'reclaim']]];
const FIELD = {
  path: { label: 'Project folder', placeholder: '/Users/you/code/my-app', hint: 'Full path on this Mac' }, tag: { label: 'Image tag', placeholder: 'my-app:latest' },
  image: { label: 'Image', placeholder: 'my-app:latest' }, source: { label: 'Source image', placeholder: 'my-app:candidate' }, name: { label: 'Container name', placeholder: 'my-app' },
  dockerfile: { label: 'Dockerfile', placeholder: 'Dockerfile (optional)', hint: 'Relative to the project folder' }, build_args: { label: 'Build arguments', type: 'textarea', placeholder: 'KEY=value, one per line' },
  no_cache: { label: 'Build from scratch (no cache)', type: 'check' }, platform: { label: 'Platform', type: 'select', options: [['', 'Same as this Mac'], ['linux/arm64', 'linux/arm64 (Apple silicon)'], ['linux/amd64', 'linux/amd64 (Intel servers)']] },
  command: { label: 'Test command', placeholder: 'npm test' }, mount_project: { label: 'Mount the project folder at /workspace', type: 'check' },
  build: { label: 'Rebuild images', type: 'check' }, pull: { label: 'Pull newer base images first', type: 'check' },
  port: { label: 'Port', placeholder: '8080' }, url_path: { label: 'Path', placeholder: '/health' }, timeout: { label: 'Give up after (seconds)', placeholder: '60' },
};
async function viewBuilds(root, args) {
  const d = await call('workflow-list'); if (!d.ok) return root.append(errorBox(d));
  cache.workflows = d.workflows;
  if (args[0] === 'new' || args[0] === 'edit') return buildEditor(root, d, args);
  if (args[0] === 'run') return buildRun(root, args[1]);
  root.append(pageHead('Builds', 'Workflows that build, test and deploy your apps in one click.', d.workflows.length ? [B('New workflow', () => go('builds/new'), { cls: 'primary', icon: 'plus' })] : null));
  const tpl = h('div', { class: 'templates' }, Object.entries(d.templates).map(([k, t]) => { const b = B('', () => go('builds/new/' + k), { cls: 'template' }); b.append(h('b', {}, { dockerfile: 'Build & run a Dockerfile', compose: 'Deploy a Compose project', ci: 'Build, test & push' }[k] || t.name), h('small', {}, t.description), h('div', { class: 'wf-steps' }, t.steps.map(st => h('span', { class: 'chip' }, ic(STEP_ICON[st.type]), d.steps[st.type].label)))); return b }), (() => { const b = B('', () => go('builds/new/blank'), { cls: 'template' }); b.append(h('b', {}, 'Start blank'), h('small', {}, 'Pick your own steps.')); return b })());
  if (!d.workflows.length) { root.append(card('Create your first workflow', [h('p', { style: 'margin-bottom:16px' }, 'Pick a starting point. You only need to enter your project folder.'), tpl])); return }
  d.workflows.forEach(wf => {
    const last = d.history.find(x => x.workflow === wf.name), runningJob = d.running[wf.name];
    root.append(card(null, h('div', {},
      h('div', { style: 'display:flex;align-items:flex-start;gap:14px' },
        h('div', { style: 'flex:1;min-width:0' }, h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, h('h2', {}, wf.name), wf.watch ? pill('Auto-run on file changes', 'info plain') : null, runningJob ? pill('Running', 'info') : last ? statusPill(last.status) : pill('Never run', 'off')), wf.description ? h('p', { style: 'margin-top:4px;font-size:13px' }, wf.description) : null),
        h('div', { class: 'actions' }, runningJob ? [B('Watch', () => go('builds/run/' + runningJob), { icon: 'eye' }), B('Cancel', b => run('workflow-cancel', { job: runningJob }, { button: b, label: 'Cancel ' + wf.name }), { cls: 'danger', icon: 'x' })] : B('Run', b => runWorkflow(wf.name, b), { cls: 'primary', icon: 'play' }),
          moreBtn([{ label: 'Edit', icon: 'edit', fn: () => go('builds/edit/' + wf.name) }, { label: 'Duplicate', icon: 'copy', fn: () => { S('wfdraft').key = null; ui.wfDup = wf; go('builds/new/duplicate') } }, last ? { label: 'Last output', icon: 'logs', fn: () => openJob(last.job) } : null, '-', { label: 'Delete', icon: 'trash', danger: true, fn: () => run('workflow-delete', { name: wf.name }, { label: 'Delete workflow', confirm: { title: `Delete ${wf.name}?`, body: 'Run history is kept.', ok: 'Delete', danger: true } }) }]))),
      h('div', { class: 'wf-steps' }, wf.steps.map((st, i) => h('span', { class: 'chip' }, ic(STEP_ICON[st.type]), `${i + 1}. ${d.steps[st.type].label}`))),
      last ? h('p', { class: 'hint' }, `Last run ${last.time} · ${last.status} in ${last.seconds}s · ${last.trigger}`) : null)));
  });
  if (d.history.length) root.append(card('History', dataTable(S('wfhist'), d.history, [{ key: 'workflow', label: 'Workflow', render: x => h('span', { class: 'cell-main' }, x.workflow) }, { key: 'status', label: 'Result', render: x => statusPill(x.status) }, { key: 'trigger', label: 'Trigger' }, { key: 'time', label: 'Started' }, { key: 'seconds', label: 'Duration', render: x => x.seconds + 's' }], { rowKey: x => x.job, onRow: x => openJob(x.job) })));
  root.append(card('Start from a template', tpl));
}
async function runWorkflow(name, b) {
  const r = await run('workflow-run', { name }, { button: b, label: 'Run ' + name, refresh: false, quietJob: true });
  if (r && r.ok) go('builds/run/' + r.job);
}
function buildEditor(root, d, args) {
  const s = S('wfdraft'), key = args.join('/');
  if (s.key !== key) {
    s.key = key;
    if (args[0] === 'edit') { const wf = d.workflows.find(w => w.name === args[1]); if (!wf) { root.append(empty('hammer', 'Workflow not found', '', [B('Back to Builds', () => go('builds'))])); return } s.wf = JSON.parse(JSON.stringify(wf)); s.previous = wf.name }
    else if (args[1] === 'duplicate' && ui.wfDup) { s.wf = JSON.parse(JSON.stringify(ui.wfDup)); s.wf.name = ui.wfDup.name + '-copy'; s.previous = null }
    else { const t = d.templates[args[1]]; s.wf = t ? JSON.parse(JSON.stringify(t)) : { name: 'my-workflow', description: '', steps: [] }; s.previous = null }
    s.folder = (s.wf.steps.find(x => x.path) || {}).path || '';
  }
  const wf = s.wf;
  const save = async (b, andRun) => {
    if (!wf.steps.length) return toast('Add at least one step', 'bad');
    const r = await run('workflow-save', { workflow: wf, previous: s.previous }, { button: b, label: 'Save workflow', refresh: false, success: 'Workflow saved' });
    if (!r || !r.ok) return;
    s.key = null;
    if (andRun) { const x = await run('workflow-run', { name: r.workflow.name }, { label: 'Run ' + r.workflow.name, refresh: false, quietJob: true }); if (x && x.ok) return go('builds/run/' + x.job) }
    go('builds');
  };
  root.append(pageHead(s.previous ? 'Edit ' + s.previous : 'New workflow', null, [B('Cancel', () => { s.key = null; go('builds') }), B('Save', b => save(b, false)), B('Save & run', b => save(b, true), { cls: 'primary', icon: 'play' })], ['#/builds', 'Builds']));
  const name = h('input', { value: wf.name }), desc = h('input', { value: wf.description || '', placeholder: 'What does this workflow do?' }), folder = h('input', { value: s.folder, placeholder: '/Users/you/code/my-app' });
  name.oninput = () => wf.name = name.value.trim(); desc.oninput = () => wf.description = desc.value;
  folder.onchange = () => { const old = s.folder; s.folder = folder.value.trim(); wf.steps.forEach(st => { if ('path' in st && (!st.path || st.path === old)) st.path = s.folder }); drawSteps() };
  root.append(card('Basics', [h('div', { class: 'fields' }, field('Name', name, 'lowercase-with-dashes'), field('Description', desc)), field('Project folder', folder, 'Used by every step that needs a folder. You can still change it per step.'),
    toggleRow('Run automatically when files change', 'Checks the project folder every 10 seconds (ignores .git, node_modules and build output).', !!wf.watch, v => wf.watch = v)]));
  const list = h('div'), stepsCard = card('Steps', [list, h('div', { class: 'actions', style: 'margin-top:4px' }, B('Add step', b => openMenu(b, STEP_GROUPS.flatMap(([g, types], gi) => [gi ? '-' : null, ...types.map(t => ({ label: d.steps[t].label, icon: STEP_ICON[t], fn: () => { const st = { type: t }; d.steps[t].fields.forEach(f => st[f] = f === 'path' ? s.folder : FIELD[f].type === 'check' ? (f === 'build') : ''); if (t === 'wait-http') { st.url_path = '/'; st.timeout = '60' } wf.steps.push(st); drawSteps() } }))])), { icon: 'plus' }))]);
  function drawSteps() {
    list.replaceChildren(...wf.steps.map((st, i) => {
      const defs = d.steps[st.type], body = h('div', { class: 'fields' }), extra = h('div');
      defs.fields.forEach(f => {
        if (f === 'path' && st.type === 'test' && !st.mount_project) return;
        if (f === 'path' && !st._custom && (st.path || '') === (s.folder || '')) { extra.append(h('p', { class: 'hint', style: 'margin:0 0 10px' }, s.folder ? 'Uses the project folder above. ' : 'Uses the project folder above (set it in Basics). ', h('a', { href: '#', onclick: e => { e.preventDefault(); st._custom = true; drawSteps() } }, 'Use a different folder'))); return }
        const def = { ...FIELD[f], ...(f === 'port' && st.type === 'replace' ? { label: 'Port (host:container)', placeholder: '8080:80' } : {}), ...(f === 'port' && st.type === 'wait-http' ? { label: 'Port on this Mac' } : {}) };
        if (def.type === 'check') { const c = h('input', { type: 'checkbox', checked: !!st[f] }); c.onchange = () => { st[f] = c.checked; if (f === 'mount_project') { if (c.checked && !st.path) st.path = s.folder; drawSteps() } }; extra.append(h('label', { class: 'check' }, c, h('span', {}, def.label))); return }
        let inp;
        if (def.type === 'select') { inp = h('select', {}, def.options.map(o => h('option', { value: o[0] }, o[1]))); inp.value = st[f] || '' }
        else inp = h(def.type === 'textarea' ? 'textarea' : 'input', { value: st[f] ?? '', placeholder: def.placeholder || '', rows: def.type === 'textarea' ? 3 : null });
        inp.oninput = inp.onchange = () => st[f] = inp.value;
        (def.type === 'textarea' || f === 'path' || f === 'command' ? extra : body).append(field(def.label, inp, def.hint));
      });
      const keep = h('input', { type: 'checkbox', checked: !!st.continue_on_error }); keep.onchange = () => st.continue_on_error = keep.checked;
      extra.append(h('label', { class: 'check' }, keep, h('span', { class: 'muted' }, 'Keep going if this step fails')));
      const mv = (j) => { const [x] = wf.steps.splice(i, 1); wf.steps.splice(j, 0, x); drawSteps() };
      return h('div', { class: 'step-card' }, h('div', { class: 'sh' }, h('span', { class: 'num' }, i + 1), ic(STEP_ICON[st.type]), h('b', {}, defs.label),
        B('', () => mv(i - 1), { cls: 'ghost sm icon', icon: 'up', title: 'Move up', disabled: i === 0 }), B('', () => mv(i + 1), { cls: 'ghost sm icon', icon: 'down', title: 'Move down', disabled: i === wf.steps.length - 1 }), B('', () => { wf.steps.splice(i, 1); drawSteps() }, { cls: 'ghost sm icon', icon: 'trash', title: 'Remove step' })),
        h('div', { class: 'sb' }, body.children.length ? body : null, extra));
    }));
    if (!wf.steps.length) list.append(empty('hammer', 'No steps yet', 'Add a step to get started.'));
  }
  drawSteps(); root.append(stepsCard);
  root.append(h('p', { class: 'hint' }, 'Steps run in order and stop at the first failure. Nothing runs in a shell on your Mac; the test command runs inside a throwaway container.'));
}
function buildRun(root, id) {
  const head = h('div'), timeline = h('ul', { class: 'timeline' }), pre = h('pre', { class: 'tall' }, 'Starting…');
  root.append(head, h('div', { class: 'grid2', style: 'grid-template-columns:minmax(240px,320px) 1fr' }, card('Steps', timeline), card('Output', pre)));
  let wfName = '';
  const tick = async () => {
    const r = await call('job-get', { id });
    if (!r.ok) { head.replaceChildren(pageHead('Run not found', 'Output is kept only while the dashboard runs.', null, ['#/builds', 'Builds'])); pre.textContent = ''; return false }
    const j = r.job; wfName = j.workflow || 'Job';
    const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30;
    head.replaceChildren(pageHead(wfName, null, j.status === 'running' ? [B('Cancel', b => run('workflow-cancel', { job: id }, { button: b, label: 'Cancel run', refresh: false }), { cls: 'danger', icon: 'x' })] : [B('Edit', () => go('builds/edit/' + wfName), { icon: 'edit' }), B('Run again', b => runWorkflow(wfName, b), { cls: 'primary', icon: 'play' })], ['#/builds', 'Builds']));
    head.querySelector('h1').append(' ', statusPill(j.status));
    timeline.replaceChildren(...(j.steps || []).map((s, i) => h('li', {}, h('span', { class: 'chip ' + s.status }, `${i + 1}. ${s.title}`), h('span', { class: 't' }, s.seconds != null ? s.seconds + 's' : s.status))));
    pre.textContent = (j.lines || []).join('\n') || 'Waiting for output…';
    if (atEnd) pre.scrollTop = pre.scrollHeight;
    return j.status === 'running';
  };
  tick().then(running => { if (running) viewTimer(async () => { if (!(await tick())) { viewTimers.forEach(clearInterval); viewTimers = [] } }, 1000) });
}

/* Projects (Compose) */
/* Kubernetes (k3d clusters) */
const K8S_EXAMPLE = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: hello
spec:
  replicas: 2
  selector:
    matchLabels: { app: hello }
  template:
    metadata:
      labels: { app: hello }
    spec:
      containers:
        - name: web
          image: nginx:alpine
          ports: [{ containerPort: 80 }]
          resources:
            limits: { memory: 64Mi, cpu: 100m }
---
apiVersion: v1
kind: Service
metadata:
  name: hello
spec:
  selector: { app: hello }
  ports: [{ port: 80 }]
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: hello
spec:
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: hello, port: { number: 80 } } }
`;
async function newClusterModal() {
  const v = await modal({
    title: 'New Kubernetes cluster', ok: 'Create cluster',
    body: 'A cluster runs as a few containers inside your Docker VM. A 1-server, 1-agent cluster uses about 600 MB and is ready in about a minute.',
    fields: [
      { name: 'name', label: 'Name', placeholder: 'dev', hint: 'Lowercase letters, numbers and dashes. kubectl context: k3d-<name>' },
      { name: 'servers', label: 'Control-plane servers', type: 'select', options: [['1', '1 (normal)'], ['3', '3 (high availability, about 3× memory)']] },
      { name: 'agents', label: 'Worker agents', type: 'select', value: '1', options: [['0', '0 (server also runs workloads)'], ['1', '1'], ['2', '2'], ['3', '3']] },
      { name: 'ports', label: 'Open ports on this Mac (optional)', placeholder: '8080:80, 8443:443', hint: 'Mac port : cluster port, through the built-in load balancer. Use 8080:80 to reach Ingress (Traefik) at http://localhost:8080' },
      { name: 'image', label: 'Kubernetes version (optional)', placeholder: 'rancher/k3s:v1.35.5-k3s1', hint: 'Leave empty for k3d\'s default. Different clusters can run different versions.' },
      { name: 'memory', label: 'Memory limit per node (optional)', placeholder: '1g', hint: 'For example 768m or 1g. Leave empty for no limit.' },
      { name: 'switch', type: 'check', label: 'Make it the active kubectl context', hint: 'Otherwise your current context stays as it is.' },
      { name: 'registry', type: 'check', label: 'Connect the shared local registry', hint: 'Push images to localhost:5050 and every connected cluster can pull them.' },
      { name: 'no_traefik', type: 'check', label: 'Leave out the Traefik ingress controller', hint: 'Saves about 50 MB if you do not need Ingress.' }],
    validate: v => /^[a-z][a-z0-9-]{0,30}$/.test(v.name) ? null : 'Use lowercase letters, numbers and dashes, starting with a letter'
  });
  if (!v) return;
  const ports = v.ports.split(/[,\s]+/).filter(Boolean);
  run('kube-create', { ...v, ports, servers: +v.servers, agents: +v.agents }, { label: 'Create cluster ' + v.name, success: `Cluster ${v.name} is ready (kubectl --context k3d-${v.name})` });
}
function applyPanel(cluster, body) {
  const ta = h('textarea', { rows: 16, class: 'mono', placeholder: 'Paste a Kubernetes manifest (YAML). Several documents separated by --- are fine.', style: 'font:12.5px/1.5 var(--mono)' });
  const out = h('div');
  const go2 = async (dry, b) => { b.disabled = true; const r = await call('kube-apply', { cluster, manifest: ta.value, dry_run: dry }); b.disabled = false; out.replaceChildren(h('pre', { style: 'margin-top:10px' }, r.ok ? (dry ? 'Valid. The cluster accepts it:\n' : '') + r.output : r.error)); if (r.ok && !dry) toast('Applied to ' + cluster) };
  body.append(ta, h('div', { class: 'actions', style: 'margin-top:10px' }, B('Validate', b => go2(true, b), { icon: 'check' }), B('Apply', b => go2(false, b), { cls: 'primary', icon: 'upload' }), B('Insert example', () => { ta.value = K8S_EXAMPLE }, { cls: 'ghost' })),
    h('p', { class: 'hint' }, 'Validate asks the cluster to check the manifest without changing anything (server-side dry run). Only apply manifests you trust.'), out);
}
function clusterDrawer(c, tab) {
  const ctx = 'k3d-' + c.name;
  openDrawer({
    title: c.name, sub: `kubectl context ${ctx} · API ${c.api || '—'}`, badge: pill(c.running ? 'Running' : 'Stopped', c.running ? 'good' : 'off'), tab,
    tabs: [
      { id: 'work', label: 'Workloads', render: async body => {
        if (!c.running) return body.append(empty('k8s', 'Cluster is stopped', 'Start it to see its workloads.'));
        const r = await call('kube-workloads', { cluster: c.name }); if (!r.ok) return body.append(errorBox(r));
        const sys = S('kpods', { sys: false });
        const draw = () => {
          const keep = x => sys.sys || !/^kube-/.test(x.namespace);
          body.replaceChildren(h('div', { class: 'toolbar' }, searchBox(sys, 'Search pods'), h('label', { class: 'check', style: 'margin:0' }, (() => { const i = h('input', { type: 'checkbox', checked: sys.sys }); i.onchange = () => { sys.sys = i.checked; draw() }; return i })(), h('span', {}, 'Show system pods'))));
          const deps = r.deployments.filter(keep);
          if (deps.length) body.append(h('h3', { style: 'margin:6px 0 8px' }, 'Deployments'), dataTable(S('kdeps'), deps, [{ key: 'name', label: 'Name', render: x => h('span', { class: 'cell-main' }, x.name) }, { key: 'namespace', label: 'Namespace' }, { key: 'ready', label: 'Ready' }],
            { rowKey: x => x.namespace + '/' + x.name, actions: x => [B('Scale', async () => { const v = await modal({ title: 'Scale ' + x.name, ok: 'Scale', fields: [{ name: 'n', label: 'Replicas', type: 'number', value: x.replicas }], validate: v => +v.n >= 0 && +v.n <= 50 ? null : 'Use 0–50' }); if (v) run('kube-scale', { cluster: c.name, namespace: x.namespace, name: x.name, replicas: +v.n }, { label: 'Scale ' + x.name, success: 'Scaled', after: () => show() }) }, { cls: 'sm' }), B('Restart', b => run('kube-restart', { cluster: c.name, namespace: x.namespace, name: x.name, kind: 'deployment' }, { button: b, label: 'Restart ' + x.name, success: 'Rolling restart started' }), { cls: 'sm ghost', icon: 'restart' })] }));
          body.append(h('h3', { style: 'margin:16px 0 8px' }, 'Pods'), dataTable(sys, r.pods.filter(keep), [
            { key: 'name', label: 'Pod', render: x => h('span', { class: 'cell-main' }, x.name) }, { key: 'namespace', label: 'Namespace' },
            { key: 'phase', label: 'Status', render: x => pill(x.phase, x.phase === 'Running' || x.phase === 'Succeeded' ? 'good' : /Err|Crash|BackOff|Failed/.test(x.phase) ? 'bad' : 'warn') },
            { key: 'ready', label: 'Ready' }, { key: 'restarts', label: 'Restarts' }],
            { rowKey: x => x.namespace + '/' + x.name, emptyTitle: 'No pods', emptyText: 'Apply a manifest in the Apply tab.',
              actions: x => [B('Logs', () => openDrawer({ title: x.name, sub: x.namespace + ' · ' + c.name, tabs: [{ id: 'l', label: 'Logs', render: async b => { const l = await call('kube-logs', { cluster: c.name, namespace: x.namespace, pod: x.name }); b.append(h('pre', { class: 'tall' }, l.ok ? (l.output || '(no output)') : l.error)) } }] }), { cls: 'sm', icon: 'logs' }),
                moreBtn([{ label: 'Delete pod (it is recreated if managed)', icon: 'trash', danger: true, fn: () => run('kube-delete-pod', { cluster: c.name, namespace: x.namespace, pod: x.name }, { label: 'Delete pod ' + x.name, confirm: { title: `Delete pod ${x.name}?`, body: 'A pod owned by a deployment is replaced automatically.', ok: 'Delete', danger: true } }) }])] }));
          const svcs = r.services.filter(keep);
          if (svcs.length) body.append(h('h3', { style: 'margin:16px 0 8px' }, 'Services'), dataTable(S('ksvcs'), svcs, [{ key: 'name', label: 'Name', render: x => h('span', { class: 'cell-main' }, x.name) }, { key: 'namespace', label: 'Namespace' }, { key: 'type', label: 'Type' }, { key: 'ports', label: 'Ports' }], { rowKey: x => x.namespace + '/' + x.name }));
        };
        sys.redraw = draw; draw();
      } },
      { id: 'nodes', label: 'Nodes', render: async body => {
        if (!c.running) return body.append(empty('k8s', 'Cluster is stopped', 'Start it to see its nodes.'));
        const r = await call('kube-nodes', { cluster: c.name }); if (!r.ok) return body.append(errorBox(r));
        body.append(dataTable(S('knodes'), r.nodes, [{ key: 'name', label: 'Node', render: x => h('span', { class: 'cell-main' }, x.name) }, { key: 'roles', label: 'Role' }, { key: 'ready', label: 'Status', render: x => pill(x.ready ? 'Ready' : 'Not ready', x.ready ? 'good' : 'bad') }, { key: 'version', label: 'Version' }], { rowKey: x => x.name }),
          h('p', { class: 'hint' }, 'Nodes are containers in your Docker VM, so they share its CPU and memory.'));
      } },
      { id: 'apply', label: 'Apply', render: body => applyPanel(c.name, body) },
      { id: 'connect', label: 'Connect', render: body => body.append(
        h('p', {}, 'Use this cluster from Terminal. Your kubeconfig (~/.kube/config) already has its context:'),
        h('pre', {}, `kubectl --context ${ctx} get pods -A\nkubectl config use-context ${ctx}   # make it the default`),
        h('p', { style: 'margin-top:14px' }, 'Run an image you built locally (no registry needed):'),
        h('pre', {}, `k3d image import my-app:latest -c ${c.name}\nkubectl --context ${ctx} create deployment my-app --image=my-app:latest`),
        h('p', { class: 'hint' }, 'Imported images need imagePullPolicy: IfNotPresent (or a tag other than :latest).'),
        c.ports.length ? [h('p', { style: 'margin-top:14px' }, 'Open on this Mac:'), h('pre', {}, c.ports.map(p => 'http://localhost:' + p.split('→')[0]).join('\n'))] : null) },
    ]
  });
  const show = () => clusterDrawer(c, 'work');
}
async function viewKube(root, args = []) {
  root.append(pageHead('Kubernetes', 'Run several Kubernetes clusters at once. Each cluster is a few containers inside your Docker VM, and its API listens only on this Mac.', [B('New cluster', () => newClusterModal(), { cls: 'primary', icon: 'plus' })]));
  const [st, vm] = await Promise.all([call('kube-status'), call('vm-info')]);
  if (!st.ok) return root.append(errorBox(st));
  if (!st.k3d || !st.kubectl) return root.append(card('Set up Kubernetes', [h('p', { style: 'margin-bottom:10px' }, 'Clusters are created with k3d (Kubernetes in Docker, using k3s). Install it once:'), h('pre', {}, 'brew install k3d kubectl'), h('div', { class: 'actions', style: 'margin-top:12px' }, B('Check again', () => refresh(), { cls: 'primary', icon: 'restart' }))]));
  if (st.error) root.append(card(null, h('div', { class: 'attn' }, h('div', { class: 'ic warn' }, ic('alert')), h('div', { class: 'tx' }, h('b', {}, 'Docker is not reachable'), h('small', {}, st.error)), B('Start Docker', b => run('vm-start-current', {}, { button: b, label: 'Start Docker' }), { cls: 'sm primary' }))));
  const gib = vm.vm && vm.vm.memory_gib, clusters = st.clusters || [];
  if (gib && gib < 4 && clusters.length) root.append(card(null, h('div', { class: 'attn' }, h('div', { class: 'ic info' }, ic('chip')), h('div', { class: 'tx' }, h('b', {}, `Docker has ${gib} GiB of memory`), h('small', {}, 'Each cluster uses roughly 0.5–1 GB. For two or more clusters, give Docker 4 GiB in Settings and add swap on the Memory page.')), B('Open Settings', () => go('settings'), { cls: 'sm' }))));
  root.append(h('div', { class: 'toolbar' }, h('span', { class: 'muted' }, `k3d ${st.k3d} · kubectl context: `), h('code', { class: 'mono' }, st.context || 'none'), st.registry ? pill('Registry localhost:5050', 'info plain') : null));
  if (!clusters.length) return root.append(card(null, empty('k8s', 'No clusters yet', 'Create one cluster per project or environment, for example dev, staging and ml. They run side by side.', [B('New cluster', () => newClusterModal(), { cls: 'primary', icon: 'plus' })])));
  const grid = h('div', { class: 'grid2' });
  clusters.forEach(c => {
    const active = st.context === c.context;
    grid.append(card(null, [
      h('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap' }, h('h2', { style: 'cursor:pointer' }, c.name), pill(!c.running ? 'Stopped' : c.ready ? 'Running' : 'Starting…', !c.running ? 'off' : c.ready ? 'good' : 'warn'), active ? pill('Active in kubectl', 'info plain') : null),
      h('div', { class: 'kv-grid', style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px' },
        h('div', { class: 'kv' }, h('span', {}, 'Servers'), h('b', {}, `${c.servers_running}/${c.servers}`)), h('div', { class: 'kv' }, h('span', {}, 'Agents'), h('b', {}, `${c.agents_running}/${c.agents}`)), h('div', { class: 'kv' }, h('span', {}, 'API'), h('b', { style: 'font-size:12.5px' }, c.api || '—'))),
      c.ports.length ? h('p', { class: 'hint', style: 'margin:-4px 0 10px' }, 'Ports: ', c.ports.map(p => h('a', { href: 'http://localhost:' + p.split('→')[0], target: '_blank', style: 'margin-right:8px' }, 'localhost:' + p))) : null,
      h('div', { class: 'actions' },
        B('Open', () => clusterDrawer(c), { cls: 'primary sm', icon: 'eye' }),
        c.running ? B('Stop', b => run('kube-stop', { cluster: c.name }, { button: b, label: 'Stop ' + c.name, success: c.name + ' stopped' }), { cls: 'sm', icon: 'stop' }) : B('Start', b => run('kube-start', { cluster: c.name }, { button: b, label: 'Start ' + c.name, success: c.name + ' started' }), { cls: 'sm', icon: 'play' }),
        active ? null : B('Use with kubectl', b => run('kube-use', { cluster: c.name }, { button: b, label: 'Use ' + c.name }), { cls: 'sm ghost' }),
        moreBtn([{ label: 'Apply a manifest…', icon: 'upload', fn: () => clusterDrawer(c, 'apply') }, { label: 'Import a local image…', icon: 'download', fn: async () => { const v = await modal({ title: 'Import image into ' + c.name, body: 'Copies an image from Docker into the cluster, so pods can use it without a registry.', ok: 'Import', fields: [{ name: 'image', label: 'Image', placeholder: 'my-app:latest' }] }); if (v && v.image) run('kube-import', { cluster: c.name, image: v.image }, { label: 'Import ' + v.image, success: 'Imported into ' + c.name }) } },
          { label: 'Connect from Terminal', icon: 'logs', fn: () => clusterDrawer(c, 'connect') }, '-',
          { label: 'Delete cluster…', icon: 'trash', danger: true, fn: async () => { const v = await modal({ title: `Delete cluster ${c.name}?`, body: 'All its workloads and their data are removed, along with its kubectl context. Images and volumes elsewhere in Docker are kept.', ok: 'Delete forever', danger: true, fields: [{ name: 'confirm', label: 'Type the cluster name to confirm' }], validate: v => v.confirm === c.name ? null : 'The name does not match' }); if (v) run('kube-delete', { cluster: c.name }, { label: 'Delete cluster ' + c.name, success: c.name + ' deleted' }) } }]))]));
  });
  root.append(grid);
  const deep = args[0] && clusters.find(c => c.name === args[0]);  // #/kubernetes/<cluster>/<tab>
  if (deep && !drawer) setTimeout(() => clusterDrawer(deep, { workloads: 'work', nodes: 'nodes', apply: 'apply', connect: 'connect' }[args[1]] || 'work'), 0);
  if (st.registry) root.append(card('Shared local registry', [h('p', {}, 'Push once, pull from every cluster created with "Connect the shared local registry":'), h('pre', {}, `docker tag my-app:latest localhost:5050/my-app:1.0\ndocker push localhost:5050/my-app:1.0\n# in your manifests:\nimage: ${st.registry.in_cluster}/my-app:1.0`)]));
}

async function viewProjects(root, args) {
  const d = await call('advanced'); const names = Object.keys(d.projects || {}); cache.projects = names;
  if (args[0] && d.projects[args[0]]) return projectDetail(root, args[0], d);
  const add = async () => { const v = await modal({ title: 'Add a Compose project', ok: 'Add project', fields: [{ name: 'path', label: 'Project folder', placeholder: '/Users/you/code/my-stack', hint: 'The folder that contains compose.yaml' }, { name: 'name', label: 'Project name', placeholder: 'my-stack', hint: 'lowercase, numbers, - and _' }], validate: v => !v.path ? 'Enter the folder' : !/^[a-z0-9][a-z0-9_-]*$/.test(v.name) ? 'Use a lowercase name like my-stack' : null }); if (v) run('workspace-save', { name: v.name, path: v.path }, { label: 'Add project', success: 'Added ' + v.name, after: () => go('projects/' + v.name) }) };
  root.append(pageHead('Projects', 'Multi-container apps defined by a Compose file.', names.length ? [B('Add project', add, { cls: 'primary', icon: 'plus' })] : null));
  if (!names.length) return root.append(card(null, empty('compose', 'No projects yet', 'Add a folder with a compose.yaml to deploy, scale and monitor it here.', [B('Add project', add, { cls: 'primary', icon: 'plus' })])));
  root.append(h('div', { class: 'grid2' }, names.map(n => { const c = card(null, h('div', {}, h('div', { style: 'display:flex;align-items:center;gap:10px' }, h('div', { class: 'ic', style: 'width:34px;height:34px;border-radius:9px;background:var(--blue-soft);color:var(--blue);display:grid;place-items:center' }, ic('compose')), h('div', { style: 'flex:1;min-width:0' }, h('h2', {}, n), h('p', { class: 'mono', style: 'overflow-wrap:anywhere' }, d.projects[n].path))),
    h('div', { class: 'actions', style: 'margin-top:14px' }, B('Deploy', b => run('workspace-deploy', { name: n }, { button: b, label: 'Deploy ' + n }), { cls: 'primary sm', icon: 'play' }), B('Stop', b => run('workspace-stop', { name: n }, { button: b, label: 'Stop ' + n, confirm: { title: `Stop ${n}?`, ok: 'Stop' } }), { cls: 'sm', icon: 'stop' }), B('Open', () => go('projects/' + n), { cls: 'sm ghost' }))));
    c.style.cursor = 'pointer'; c.onclick = () => go('projects/' + n); return c })));
}
async function projectDetail(root, name, d) {
  const s = S('project:' + name, { tab: 'services' }), p = d.projects[name];
  root.append(pageHead(name, p.path, [B('Logs', b => run('workspace-log-stream', { name }, { button: b, label: 'Logs ' + name, refresh: false, quietJob: true, after: r => openJob(r.job) }), { icon: 'logs' }), B('Stop', b => run('workspace-stop', { name }, { button: b, label: 'Stop ' + name, confirm: { title: `Stop ${name}?`, ok: 'Stop' } }), { icon: 'stop' }), B('Deploy', b => run('workspace-deploy', { name }, { button: b, label: 'Deploy ' + name }), { cls: 'primary', icon: 'play' })], ['#/projects', 'Projects']));
  root.append(tabs(s, [['services', 'Services'], ['compose', 'Compose file'], ['env', 'Environment'], ['automation', 'Autoscaling']]));
  if (s.tab === 'services') {
    const r = await call('workspace-services', { name });
    if (!r.ok) return root.append(errorBox(r));
    root.append(dataTable(S('svc:' + name), r.services, [{ key: 'service', label: 'Service', render: x => h('div', {}, h('div', { class: 'cell-main' }, x.service), h('div', { class: 'cell-sub' }, x.name)) }, { key: 'state', label: 'State', render: x => pill(x.state || 'unknown', x.state === 'running' ? '' : 'off') }, { key: 'health', label: 'Health', render: x => x.health === 'not configured' ? h('span', { class: 'muted' }, '—') : pill(x.health, x.health === 'healthy' ? '' : x.health === 'unhealthy' ? 'bad' : 'warn') }, { key: 'urls', label: 'Open', nosort: true, render: x => x.urls.length ? x.urls.map(u => h('a', { class: 'portlink', href: u.replace('127.0.0.1', location.hostname), target: '_blank', rel: 'noopener noreferrer' }, u.split(':').pop() + ' ↗')) : h('span', { class: 'muted' }, '—') }], {
      rowKey: x => x.name, onRow: x => openContainer(x.name), emptyTitle: 'Nothing deployed yet', emptyText: 'Deploy the project to start its services.', emptyActions: [B('Deploy', b => run('workspace-deploy', { name }, { button: b, label: 'Deploy ' + name }), { cls: 'primary', icon: 'play' })],
      actions: x => [moreBtn([{ label: 'Scale…', icon: 'layers', fn: async () => { const v = await modal({ title: `Scale ${x.service}`, ok: 'Scale', fields: [{ name: 'n', label: 'Replicas', value: '2', hint: 'Needs no fixed host port or container_name in Compose.' }] }); if (v) run('workspace-scale', { name, service: x.service, replicas: v.n }, { label: 'Scale ' + x.service }) } }, ...x.urls.map(u => ({ label: 'Health check ' + u.split(':').pop(), icon: 'pulse', fn: async () => { const v = await modal({ title: 'HTTP health check', ok: 'Check', fields: [{ name: 'path', label: 'Path', value: '/health' }] }); if (v) run('workspace-probe', { name, port: u.split(':').pop(), path: v.path }, { label: 'Health check', refresh: false, after: r => toast(r.output.replace(/[{}"\n]/g, ' ').trim().slice(0, 150), 'ok') }) } })), { label: 'Run once (seed / migration)…', icon: 'play', fn: () => run('workspace-seed', { name, service: x.service }, { label: 'Run ' + x.service + ' once', confirm: { title: `Run ${x.service} once?`, body: 'Starts a one-off copy of this service, e.g. for migrations or seed data.', ok: 'Run' } }) }])] }));
    r.edges && r.edges.length && root.append(h('p', { class: 'hint' }, 'Depends on: ' + r.edges.map(e => `${e.from} → ${e.to}`).join(', ')));
  } else if (s.tab === 'compose') {
    const r = await call('workspace-read', { name }); const ta = h('textarea', { rows: 22, spellcheck: false, value: r.ok ? r.output : '' });
    const checkpoints = (d.checkpoints || []).filter(c => c.startsWith(name + '-compose-'));
    root.append(card(r.file || 'compose.yaml', [r.ok ? ta : errorBox(r), h('div', { class: 'actions', style: 'margin-top:12px' }, B('Validate & save', b => run('workspace-config', { name, content: ta.value }, { button: b, label: 'Save Compose file', success: 'Saved. Deploy to apply.', confirm: { title: 'Save Compose file?', body: 'It is validated first, and the previous version is kept so you can roll back.', ok: 'Save' } }), { cls: 'primary', icon: 'check' }),
      checkpoints.length ? B(`Roll back (${checkpoints.length} versions)…`, async () => { const v = await modal({ title: 'Restore an earlier version', ok: 'Restore', body: 'Replaces the Compose file. Deploy afterwards to apply it.', fields: [{ name: 'c', label: 'Version', type: 'select', options: checkpoints.map((c, i) => [c, 'Saved version ' + (checkpoints.length - i)]) }] }); if (v) run('workspace-rollback', { name, checkpoint: v.c }, { label: 'Roll back Compose file' }) }, { icon: 'restart' }) : null), h('p', { class: 'hint' }, 'Validated with docker compose before saving.')]));
  } else if (s.tab === 'env') {
    const ta = h('textarea', { rows: 14, spellcheck: false, placeholder: 'KEY=value' }), wrap = h('div');
    const load = async b => { const r = await run('workspace-env-read', { name }, { button: b, label: 'Load .env', refresh: false, success: 'Loaded .env' }); if (r && r.ok) { ta.value = r.output; wrap.replaceChildren(ta, h('div', { class: 'actions', style: 'margin-top:12px' }, B('Validate & save', bb => run('workspace-env-save', { name, content: ta.value }, { button: bb, label: 'Save .env', refresh: false, success: 'Saved .env', confirm: { title: 'Save .env?', body: 'A private backup of the old file is kept.', ok: 'Save' } }), { cls: 'primary', icon: 'check' }))) } };
    wrap.append(h('div', { class: 'empty', style: 'padding:24px' }, h('div', { class: 'ico' }, ic('key')), h('b', {}, '.env usually holds secrets'), h('p', {}, 'It is only shown when you ask, and stays on this Mac.'), h('div', { class: 'actions' }, B('Show .env', load, { icon: 'eye' }))));
    root.append(card('Environment variables', wrap));
  } else {
    const pol = p.policy || { enabled: false, service: '', min: 1, max: 2, high: 75, low: 15, idle_minutes: 0 };
    const f = {}; const inp = (k, label, hint) => { f[k] = h('input', { value: pol[k] ?? '' }); return field(label, f[k], hint) };
    let enabled = !!pol.enabled;
    root.append(card('Autoscaling', [toggleRow('Scale automatically on CPU', 'Adds a replica when busy and removes one when idle. Runs while the dashboard is open; 3-minute cooldown.', enabled, v => enabled = v),
      h('div', { class: 'fields', style: 'margin-top:14px' }, inp('service', 'Service'), inp('min', 'Min replicas'), inp('max', 'Max replicas'), inp('high', 'Scale up above CPU %'), inp('low', 'Scale down below CPU %'), inp('idle_minutes', 'Stop after idle minutes', '0 = never')),
      B('Save', b => run('workspace-policy', { name, enabled, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.value])) }, { button: b, label: 'Save autoscaling', success: 'Autoscaling saved' }), { cls: 'primary' }),
      h('p', { class: 'hint' }, 'Idle-stop uses low CPU as a hint, not proof of no traffic. Avoid it for databases.')]));
  }
}

/* Memory */
async function viewMemory(root, args) {
  const s = S('memory'); s.tab = args[0] || 'overview';
  root.append(pageHead('Memory', 'Keep the Colima VM healthy: free memory, add a safety net, and find what uses it.', [B('Clean up…', cleanupModal, { icon: 'eraser' }), B('Free memory now', freeMemory, { cls: 'primary', icon: 'bolt' })]));
  root.append(tabs(s, [['overview', 'Overview'], ['containers', 'By container'], ['automation', 'Automation'], ['ai', 'Ask Gemini']], 'memory'));
  if (s.tab === 'ai') return memoryAI(root);
  const r = await call('memguard-status'); if (!r.ok) return root.append(errorBox(r));
  const vm = r.vm, st = r.settings;
  if (s.tab === 'containers') {
    root.append(dataTable(S('memct'), r.containers, [{ key: 'name', label: 'Container', render: x => h('span', { class: 'cell-main' }, x.name) }, { key: 'used_mb', label: 'Used', render: x => fmtMB(x.used_mb) }, { key: 'limit_mb', label: 'Limit', render: x => fmtMB(x.limit_mb) }, { key: 'percent', label: 'Usage', render: x => h('div', {}, x.percent.toFixed(1) + '%', h('div', { class: 'meter' }, h('i', { class: x.percent > 90 ? 'crit' : x.percent > 75 ? 'hot' : '', style: `width:${Math.min(100, x.percent)}%` }))) }], {
      rowKey: x => x.id, emptyTitle: 'No running containers', onRow: x => openContainer(x.name),
      actions: x => [B('Set limit', async () => { const v = await modal({ title: `Memory limit for ${x.name}`, ok: 'Apply', body: `Using ${fmtMB(x.used_mb)} now. A hard limit stops it from taking all VM memory.`, fields: [{ name: 'mb', label: 'Hard limit (MiB)', value: String(Math.max(64, Math.ceil(x.used_mb * 1.5 / 64) * 64)) }, { name: 'reserve', label: 'Soft reservation (MiB, optional)', value: '0' }] }); if (v) run('memory-limit', { id: x.id, mb: v.mb, reserve: v.reserve }, { label: 'Set limit for ' + x.name }) }, { cls: 'sm' })] }));
    root.append(h('p', { class: 'hint' }, 'Limits reset when a container is recreated. Add mem_limit to your Compose file to keep them.'));
    return;
  }
  if (s.tab === 'automation') return memoryAutomation(root, st);
  if (!vm) return root.append(card(null, empty('chip', 'Docker is stopped', r.vm_error || 'Start Docker to see VM memory.', [B('Start Docker', b => run('vm-start-current', {}, { button: b, label: 'Start Docker' }), { cls: 'primary', icon: 'play' })])));
  const used = vm.total_mb - vm.available_mb, up = used / vm.total_mb * 100, cp = Math.min(vm.cache_mb, vm.available_mb) / vm.total_mb * 100, psi = vm.psi.avg10;
  const stat = (l, v, sub, cls = '') => h('div', { class: 'stat ' + cls }, h('div', { class: 'l' }, l), h('span', { class: 'v' }, v), h('div', { class: 's' }, sub));
  const body = [h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline' }, h('b', { style: 'font-size:15px' }, `${fmtMB(used)} of ${fmtMB(vm.total_mb)} in use`), h('span', { class: 'muted' }, Math.round(up) + '%')),
    h('div', { class: 'membar' }, h('span', { class: 'used', style: `width:${up.toFixed(1)}%` }), h('span', { class: 'cache', style: `width:${cp.toFixed(1)}%` })),
    h('div', { class: 'legend' }, h('span', { class: 'used' }, 'Apps ' + fmtMB(used)), h('span', { class: 'cache' }, 'Cache ' + fmtMB(vm.cache_mb) + ' (freeable)'), h('span', {}, 'Free ' + fmtMB(vm.free_mb))),
    h('div', { class: 'stats' }, stat('Available', fmtMB(vm.available_mb), 'incl. freeable cache', vm.available_mb < st.min_available_mb ? 'bad' : 'good'), stat('Swap', vm.swap_total_mb ? fmtMB(vm.swap_total_mb - vm.swap_free_mb) + ' / ' + fmtMB(vm.swap_total_mb) : 'Off', vm.swap_total_mb ? 'used / total' : 'no safety net', vm.swap_total_mb ? '' : 'warn'), stat('Pressure', psi == null ? 'n/a' : psi.toFixed(1) + '%', 'time stalled, last 10 s', psi > st.psi_threshold ? 'bad' : 'good'), stat('Docker disk', (vm.disk.percent ?? '—') + '%', vm.disk.size_mb ? fmtMB(vm.disk.used_mb) + ' of ' + fmtMB(vm.disk.size_mb) : '', vm.disk.percent > 85 ? 'bad' : ''), r.host && r.host.total_mb ? stat('This Mac', r.host.free_percent != null ? r.host.free_percent + '% free' : fmtMB(r.host.total_mb), fmtMB(r.host.total_mb) + ' physical RAM') : null)];
  if (r.history && r.history.length > 1) { const w = 600, hgt = 44, pts = r.history.map((x, i) => (i / (r.history.length - 1) * w).toFixed(1) + ',' + (hgt - x.available_mb / vm.total_mb * (hgt - 4) - 2).toFixed(1)).join(' '); body.push(h('div', { class: 'hint' }, 'Available memory over time'), h('div', { html: `<svg class="spark" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#1d63ed" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>` })) }
  root.append(card('Colima VM memory', body));
  const tips = [];
  const tip = (level, title, sub, acts) => tips.push(h('div', { class: 'attn' }, h('div', { class: 'ic ' + level }, ic(level === 'good' ? 'check' : 'alert')), h('div', { class: 'tx' }, h('b', {}, title), h('small', {}, sub)), h('div', { class: 'actions' }, acts || [])));
  if (vm.available_mb < st.min_available_mb) tip('bad', 'Memory is low', 'Free caches now, or stop containers you are not using.', [B('Free memory', freeMemory, { cls: 'sm primary' })]);
  if (!vm.swap_total_mb) tip('warn', 'Add a swap safety net', 'Without swap, a full VM kills containers. With 2 GiB swap it slows down instead.', [B('Add 2 GiB swap', b => run('memguard-settings', { settings: { swap_mb: 2048 } }, { button: b, label: 'Add swap', success: 'Swap added' }), { cls: 'sm' })]);
  if ((vm.psi.avg60 || 0) > 20) tip('bad', 'The VM needs more memory', 'Memory pressure has stayed high for a minute.', [B('Change VM memory', () => go('settings'), { cls: 'sm' })]);
  if (vm.available_mb > vm.total_mb * 0.7 && r.host && r.host.free_percent != null && r.host.free_percent < 25) tip('info', 'Give memory back to your Mac', 'Most VM memory is unused while your Mac is low. Restart Colima with less RAM.', [B('Change VM memory', () => go('settings'), { cls: 'sm' })]);
  if (!st.enabled) tip('info', 'Turn on automatic protection', 'Frees memory automatically when it runs low.', [B('Set up', () => go('memory/automation'), { cls: 'sm' })]);
  if (!tips.length) tip('good', 'Memory looks healthy', 'Nothing to do right now.');
  root.append(card('Recommendations', tips, { right: B('Ask Gemini', () => go('memory/ai'), { cls: 'sm ghost', icon: 'sparkles' }) }));
}
function memoryAutomation(root, st) {
  const v = { ...st };
  const num = (k, label, hint) => { const i = h('input', { type: 'number', value: v[k] }); i.oninput = () => v[k] = i.value; return field(label, i, hint) };
  const swap = h('select', {}, [[0, 'Off'], [1024, '1 GiB'], [2048, '2 GiB (recommended)'], [4096, '4 GiB'], [8192, '8 GiB']].map(([a, b]) => h('option', { value: a }, b))); swap.value = [0, 1024, 2048, 4096, 8192].includes(+v.swap_mb) ? v.swap_mb : 2048; swap.onchange = () => v.swap_mb = swap.value;
  const hour = h('select', {}, [[-1, 'Off'], ...Array.from({ length: 24 }, (_, i) => [i, String(i).padStart(2, '0') + ':00'])].map(([a, b]) => h('option', { value: a }, b))); hour.value = v.maint_hour; hour.onchange = () => v.maint_hour = hour.value;
  const level = h('select', {}, [['memory', 'Free memory only'], ['standard', 'Free memory + remove build cache & untagged images'], ['complete', 'Complete cleanup (keeps volumes)']].map(([a, b]) => h('option', { value: a }, b))); level.value = v.maint_level; level.onchange = () => v.maint_level = level.value;
  const save = b => run('memguard-settings', { settings: v }, { button: b, label: 'Save memory settings', success: 'Saved' });
  root.append(h('div', { class: 'grid2' },
    card('Protection', [toggleRow('Automatic memory guard', 'Checks the VM every 30 seconds while the dashboard runs.', !!v.enabled, x => v.enabled = x), toggleRow('Free memory when it runs low', 'Drops caches when available memory or pressure crosses the limits below.', !!v.auto_reclaim, x => v.auto_reclaim = x), toggleRow('Raise container limits when they are nearly full', 'Only for containers that already have a limit, and only while the VM has room.', !!v.auto_grow, x => v.auto_grow = x),
      h('div', { class: 'fields', style: 'margin-top:14px' }, num('min_available_mb', 'Free memory below (MiB)'), num('psi_threshold', 'Or pressure above (%)'), num('max_limit_mb', 'Never raise limits above (MiB)')), B('Save', save, { cls: 'primary' })]),
    card('Safety net & schedule', [field('Swap file in the VM', swap, 'Turns out-of-memory kills into a slowdown.'), field('Daily maintenance', hour, 'Runs once a day at this hour while the dashboard is open.'), field('What maintenance does', level), h('p', { class: 'hint', style: 'margin-bottom:12px' }, 'Disk auto-cleanup lives on the Disk page.'), B('Save', save, { cls: 'primary' })])));
}
async function memoryAI(root) {
  const st = await call('memguard-ai-status');
  const box = h('div');
  if (!st.configured) { root.append(card('Connect Gemini', [h('p', { style: 'margin-bottom:14px' }, 'Gemini reviews your memory usage and suggests fixes you can apply with one click. Get a free API key at aistudio.google.com.'), aiKeyBox(st)])); return }
  const ta = h('textarea', { rows: 3, placeholder: 'Optional: describe the problem, e.g. "postgres keeps restarting at night"', style: 'font-family:inherit;font-size:13.5px' });
  root.append(card('Ask Gemini', [ta, h('div', { class: 'actions', style: 'margin-top:12px' }, B('Analyze my memory', async b => {
    b.disabled = true; b.classList.add('loading'); box.dataset.keep = '1';  // pause Live refresh so the answer is not wiped
    const wait = h('p', { class: 'muted' }, 'Gemini is reviewing a snapshot of your VM and containers…'), t0 = Date.now();
    const tick = setInterval(() => wait.textContent = `Gemini is reviewing a snapshot of your VM and containers… ${Math.round((Date.now() - t0) / 1000)} s (usually 15–30 s)`, 1000);
    box.replaceChildren(wait);
    const r = await call('memguard-ai', { problem: ta.value }); clearInterval(tick); b.disabled = false; b.classList.remove('loading');
    if (!r.ok) return box.replaceChildren(errorBox(r));
    const a = r.advice;
    box.replaceChildren(card(null, [h('div', { style: 'display:flex;gap:10px;align-items:center;margin-bottom:10px' }, pill('Risk: ' + a.risk, a.risk === 'high' ? 'bad' : a.risk === 'medium' ? 'warn' : ''), h('b', {}, 'Summary')), h('p', {}, a.summary),
      a.findings.length ? [h('h3', { style: 'margin:16px 0 6px' }, 'What Gemini found'), a.findings.map(f => h('div', { class: 'attn' }, h('div', { class: 'ic warn' }, ic('info')), h('div', { class: 'tx' }, h('b', {}, f.title), h('small', {}, f.detail))))] : null,
      a.recommendations.length ? [h('h3', { style: 'margin:18px 0 6px' }, 'Recommended fixes'), a.recommendations.map((x, i) => h('div', { class: 'attn' }, h('div', { class: 'ic info' }, String(i + 1)), h('div', { class: 'tx' }, h('b', {}, x.title), h('small', {}, x.why)), applyRec(x)))] : null]));
  }, { cls: 'primary', icon: 'sparkles' }), B('What gets sent?', async () => { const r = await call('memguard-ai-preview', { problem: ta.value }); openDrawer({ title: 'Data sent to Gemini', sub: 'Numbers and states only: no logs, environment variables, mounts or paths.', tabs: [{ id: 'p', label: 'Snapshot', render: b => b.append(h('pre', { class: 'tall' }, r.output || r.error)) }] }) }, { cls: 'ghost', icon: 'eye' })),
    h('p', { class: 'hint' }, `Model ${st.model}. Gemini can only suggest; every fix needs your click and confirmation.`)]), box);
}
function applyRec(x) {
  const gib = mb => Math.max(1, Math.ceil(mb / 1024));
  const m = {
    reclaim: ['Free memory', b => freeMemory(b)], swap: [`Set swap ${fmtMB(x.value_mb)}`, b => run('memguard-settings', { settings: { swap_mb: x.value_mb } }, { button: b, label: 'Set swap' })],
    set_limit: [`Limit to ${fmtMB(x.value_mb)}`, b => run('memory-limit', { id: x.container, mb: x.value_mb, reserve: 0 }, { button: b, label: 'Limit ' + x.container, confirm: { title: `Limit ${x.container} to ${x.value_mb} MiB?`, body: 'Too low a limit can kill it.', ok: 'Apply' } })],
    stop_container: [`Stop ${x.container}`, b => run('stop', { id: x.container }, { button: b, label: 'Stop ' + x.container, confirm: { title: `Stop ${x.container}?`, ok: 'Stop' } })],
    cleanup: ['Clean up', b => run('memguard-clean', { categories: x.categories, approved: true }, { button: b, label: 'Cleanup', confirm: { title: 'Remove ' + x.categories.join(', ') + '?', body: 'Volumes are never touched.', ok: 'Clean up', danger: true } })],
    raise_vm_memory: [`Use ${gib(x.value_mb)} GiB`, () => { ui.vmRam = gib(x.value_mb); go('settings') }], lower_vm_memory: [`Use ${gib(x.value_mb)} GiB`, () => { ui.vmRam = gib(x.value_mb); go('settings') }],
  }[x.action];
  return m ? B(m[0], m[1], { cls: 'sm' }) : null;
}
function aiKeyBox(st) {
  const k = h('input', { type: 'password', placeholder: 'Paste your Gemini API key', autocomplete: 'off' });
  return h('div', {}, field(st.configured ? 'Replace API key' : 'Gemini API key', k, 'Stored on this Mac, readable only by your account, and never shown again.' + (st.key_source === 'environment' ? ' GEMINI_API_KEY is set and takes priority.' : '')),
    h('div', { class: 'actions' }, B('Save key', b => { if (!k.value.trim()) return toast('Paste a key first', 'bad'); run('memguard-ai-key', { key: k.value.trim() }, { button: b, label: 'Save API key', success: 'Gemini connected' }) }, { cls: 'primary', icon: 'key' }),
      st.key_source === 'saved' ? B('Remove key', b => run('memguard-ai-key', { key: '' }, { button: b, label: 'Remove API key', confirm: { title: 'Remove the saved Gemini key?', ok: 'Remove', danger: true } }), { cls: 'danger' }) : null,
      h('a', { href: 'https://aistudio.google.com/app/apikey', target: '_blank', rel: 'noopener noreferrer', style: 'font-size:13px' }, 'Get a key ↗')));
}

/* Disk */
async function viewDisk(root) {
  root.append(pageHead('Disk', 'See what fills the Docker disk, clean it, and give the space back to your Mac.', [B('Return space to macOS', returnSpace, { icon: 'download' }), B('Clean up…', () => cleanupModal(), { cls: 'primary', icon: 'eraser' })]));
  const d = await call('disk-status');
  if (!d.ok) return root.append(card(null, empty('disk', 'Docker is stopped', 'Start Docker to see and clean its disk.', [B('Start Docker', b => run('vm-start-current', {}, { button: b, label: 'Start Docker' }), { cls: 'primary', icon: 'play' })])));
  // Filesystem metadata keeps a few GB allocated, so only suggest trimming when the gap is clearly larger.
  const vm = d.vm, mac = d.mac, used = vm.used_mb * 1048576, gap = (mac.data_allocated ?? mac.allocated) - used;
  const reclaimable = (d.breakdown || []).reduce((t, x) => t + (toNum(String(x.Reclaimable).split(' ')[0]) || 0), 0) + d.logs_total;
  const stat = (l, v, sub, cls = '') => h('div', { class: 'stat ' + cls }, h('div', { class: 'l' }, l), h('span', { class: 'v' }, v), h('div', { class: 's' }, sub));
  const tips = [];
  if (mac.mac_free < 20e9) tips.push(h('div', { class: 'attn' }, h('div', { class: 'ic ' + (mac.mac_free < 10e9 ? 'bad' : 'warn') }, ic('alert')), h('div', { class: 'tx' }, h('b', {}, `Your Mac has only ${fmtBytes(mac.mac_free)} free`), h('small', {}, 'Clean up below, then return the space to macOS.'))));
  if (mac.mac_free < 30e9) tips.push(h('div', { class: 'attn' }, h('div', { class: 'ic info' }, ic('disk')), h('div', { class: 'tx' }, h('b', {}, 'Store big data on an external drive'), h('small', {}, 'Datasets, model files and backups can live on an external drive instead of your Mac.')), B('Set up', () => go('settings/storage'), { cls: 'sm' })));
  if (gap > 4e9) tips.push(h('div', { class: 'attn' }, h('div', { class: 'ic info' }, ic('download')), h('div', { class: 'tx' }, h('b', {}, `About ${fmtBytes(gap)} can go back to macOS`), h('small', {}, 'Docker already deleted this data, but the disk image on your Mac has not shrunk yet.')), B('Return it', returnSpace, { cls: 'sm primary' })));
  root.append(card('Docker disk', [
    h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline' }, h('b', { style: 'font-size:15px' }, `${fmtMB(vm.used_mb)} of ${fmtMB(vm.size_mb)} used inside the VM`), h('span', { class: 'muted' }, vm.percent + '%')),
    h('div', { class: 'membar' }, h('span', { class: 'used', style: `width:${vm.percent}%;${vm.percent > 85 ? 'background:var(--red)' : ''}` })),
    h('div', { class: 'stats' }, (mac.data_external ? stat('On ' + mac.data_external, fmtBytes(mac.data_allocated), 'Docker\'s disk (external drive)') : stat('On your Mac', fmtBytes(mac.allocated), 'actual size of the disk image')), stat('Mac free space', fmtBytes(mac.mac_free), 'of ' + fmtBytes(mac.mac_total), mac.mac_free < 10e9 ? 'bad' : mac.mac_free < 20e9 ? 'warn' : 'good'), stat('Can be cleaned', fmtBytes(reclaimable), 'unused images, cache, logs')),
    tips.length ? h('div', { style: 'margin-top:16px' }, tips) : null]));
  const row = (icon, title, sub, acts) => h('div', { class: 'attn' }, h('div', { class: 'ic info' }, ic(icon)), h('div', { class: 'tx' }, h('b', {}, title), h('small', {}, sub)), h('div', { class: 'actions' }, acts));
  const clean = (cats, label) => b => run('disk-clean', { categories: cats, trim: true, approved: true }, { button: b, label, confirm: { title: label + '?', body: 'The space is returned to macOS afterwards. Volumes are never touched.', ok: 'Clean', danger: true } });
  const by = Object.fromEntries((d.breakdown || []).map(x => [x.Type, x]));
  const sub = x => x ? `${x.Size} · ${x.Reclaimable} can be removed` : '—';
  root.append(card('What uses space', [
    row('layers', 'Images', sub(by['Images']), [B('Review', () => { S('images', { filter: 'all' }).filter = 'unused'; go('images') }, { cls: 'sm ghost' }), B('Remove unused', clean(['unused-images'], 'Remove unused images'), { cls: 'sm' })]),
    row('eraser', 'Build cache', sub(by['Build Cache']), [B('Clear', clean(['build-cache'], 'Clear build cache'), { cls: 'sm' })]),
    row('box', 'Containers', sub(by['Containers']), [B('Remove stopped', clean(['stopped-containers'], 'Remove stopped containers'), { cls: 'sm' })]),
    row('logs', 'Container logs', fmtBytes(d.logs_total) + ' in ' + d.logs.length + ' log files', [B('Clear all', b => run('disk-clear-logs', { all: true }, { button: b, label: 'Clear container logs', confirm: { title: 'Clear all container logs?', body: 'Log history is emptied. Containers keep running.', ok: 'Clear', danger: true } }), { cls: 'sm', disabled: !d.logs_total })]),
    row('db', 'Volumes (your data)', sub(by['Local Volumes']) + ' · never cleaned automatically', [B('Manage', () => go('volumes'), { cls: 'sm ghost' })])]));
  const auto = h('select', {}, [[0, 'Off'], [70, 'Above 70%'], [80, 'Above 80%'], [90, 'Above 90%']].map(([a, b]) => h('option', { value: a }, b))); auto.value = [0, 70, 80, 90].includes(d.auto_clean_percent) ? d.auto_clean_percent : 0;
  root.append(h('div', { class: 'grid2' },
    card('Largest images', d.largest.map(x => h('div', { class: 'attn' }, h('div', { class: 'tx' }, h('b', {}, x.Repository === '<none>' ? 'Untagged' : x.Repository + ':' + x.Tag), h('small', {}, x.CreatedSince)), h('b', {}, x.Size), moreBtn([{ label: 'Run', icon: 'play', fn: () => runContainerModal(x.Repository + ':' + x.Tag) }, '-', { label: 'Remove', icon: 'trash', danger: true, fn: () => run('image-remove', { id: x.Repository === '<none>' ? x.ID : x.Repository + ':' + x.Tag }, { label: 'Remove image', confirm: { title: 'Remove this image?', body: 'Docker refuses if a container uses it.', ok: 'Remove', danger: true } }) }])))),
    card('Automatic cleanup', [field('Clean build cache and untagged images when the disk is', auto, 'Checked every 30 seconds while the memory guard is on. Space is returned to macOS afterwards.'),
      B('Save', b => run('memguard-settings', { settings: { disk_clean_percent: auto.value, ...(+auto.value ? { enabled: true } : {}) } }, { button: b, label: 'Automatic cleanup', success: 'Saved' }), { cls: 'primary' }),
      h('p', { class: 'hint' }, 'For a daily cleanup, use Memory → Automation → Daily maintenance.')])));
}

/* Activity */
async function viewActivity(root, args) {
  const s = S('activity'); s.tab = args[0] || 'events';
  root.append(pageHead('Activity', 'What happened to your containers, and what the dashboard did.'));
  root.append(tabs(s, [['events', 'Container events'], ['jobs', 'Jobs'], ['log', 'Dashboard log']], 'activity'));
  if (s.tab === 'events') {
    const r = await call('events-list');
    root.append(h('div', { class: 'grid2' }, card('Alerts', [toggleRow('Notify me', 'macOS notification when a container runs out of memory, fails a health check, or a build fails.', r.settings.notify, v => run('events-settings', { notify: v }, { label: 'Notifications', success: v ? 'Notifications on' : 'Notifications off', refresh: false })), toggleRow('Auto-heal unhealthy containers', 'Restart a container when its health check fails (at most 3 times an hour).', r.settings.auto_heal, v => run('events-settings', { auto_heal: v }, { label: 'Auto-heal', success: v ? 'Auto-heal on' : 'Auto-heal off', refresh: false }))], { right: B('Send test', b => run('events-test-notification', {}, { button: b, label: 'Test notification', refresh: false }), { cls: 'sm ghost' }) }),
      card('Watcher', h('div', {}, h('div', { class: 'actions' }, r.connected ? pill('Listening for Docker events') : pill('Waiting for Docker', 'off'), B('Clear list', b => run('events-clear', {}, { button: b, label: 'Clear activity' }), { cls: 'sm ghost' })), h('p', { class: 'hint' }, 'One idle docker events process; no polling.')))));
    root.append(card('Events', r.feed.length ? r.feed.map(activityRow) : empty('bell', 'Quiet so far', 'Starts, crashes, OOM kills and health changes show up here as they happen.')));
  } else if (s.tab === 'jobs') {
    const d = await call('advanced'), list = (d.jobs || []).slice().reverse();
    root.append(dataTable(S('jobs'), list, [{ key: 'workflow', label: 'Job', render: x => h('div', {}, h('div', { class: 'cell-main' }, x.workflow || (x.lines && x.lines[0] || 'Command').slice(0, 60)), h('div', { class: 'cell-sub mono' }, x.id.slice(0, 8))) }, { key: 'status', label: 'Status', render: x => statusPill(x.status) }, { key: 'trigger', label: 'Trigger', render: x => x.trigger || 'manual' }, { key: 'code', label: 'Exit', render: x => x.code ?? '—' }], { rowKey: x => x.id, onRow: x => openJob(x.id), emptyTitle: 'No jobs yet', emptyText: 'Builds, deploys and cleanups run as jobs and show up here.' }));
  } else {
    const d = await call('advanced');
    root.append(dataTable(S('dlog'), d.events || [], [{ key: 'time', label: 'Time' }, { key: 'message', label: 'Message' }], { rowKey: x => x.time + x.message, emptyTitle: 'Nothing logged yet' }));
  }
}

/* Settings */
async function viewSettings(root, args) {
  const s = S('settings'); s.tab = args[0] || 'general';
  root.append(pageHead('Settings'));
  root.append(tabs(s, [['general', 'General'], ['storage', 'Storage'], ['ai', 'AI assistant'], ['remote', 'Remote access'], ['about', 'About']], 'settings'));
  if (s.tab === 'storage') return storageSettings(root);
  if (s.tab === 'ai') { const st = await call('memguard-ai-status'); root.append(card('Gemini', [h('div', { style: 'margin-bottom:14px' }, st.configured ? pill(`Connected · ${st.model}`) : pill('Not connected', 'off')), aiKeyBox(st), h('p', { class: 'hint' }, 'Used by Memory → Ask Gemini and container diagnostics. Only numbers and states are sent, never logs or secrets.')])); return }
  if (s.tab === 'remote') return remoteSettings(root);
  if (s.tab === 'about') { const a = await call('about'); const kv = (l, v) => h('div', { class: 'kv' }, h('span', {}, l), h('b', {}, v)); root.append(card('Colima Control', [h('div', { class: 'kvs' }, kv('Version', a.version), kv('Colima profile', a.profile), kv('Docker context', a.context), kv('Dashboard memory', a.rss_mb + ' MB'), kv('Python', a.python)), h('p', { class: 'hint' }, 'Settings and backups: ' + a.state_dir), h('p', { class: 'hint' }, 'Plain Python and JavaScript: no Electron, no Node server, no background VM of its own.')])); return }
  const [vmr, ev, mg] = await Promise.all([call('vm-info'), call('events-list'), call('memguard-get-settings')]);
  const vm = vmr.vm, on = vm && vm.status === 'Running';
  const cpu = h('input', { type: 'number', value: vm ? vm.cpus : 2, min: 1, max: 16 }), mem = h('input', { type: 'number', value: ui.vmRam || (vm ? vm.memory_gib : 2), min: 1, max: 64 }), disk = h('input', { type: 'number', value: vm ? vm.disk_gib : 60, min: 10, max: 2000 });
  const apply = async b => { const c = { cpu: cpu.value, memory: mem.value, disk: disk.value }; if (!(await confirmBox({ title: 'Apply new VM resources?', body: `Docker ${on ? 'stops, then ' : ''}starts with ${c.cpu} CPU, ${c.memory} GiB RAM and ${c.disk} GiB disk. Running containers stop.`, ok: 'Apply', danger: on }))) return; if (on) { const r = await run('vm-stop', {}, { button: b, label: 'Stop Docker', refresh: false }); if (!r || !r.ok) return } ui.vmRam = null; run('vm-start', c, { button: b, label: 'Start Docker', success: 'Docker restarted with new resources' }) };
  root.append(card('Docker engine (Colima VM)', [h('div', { class: 'actions', style: 'margin-bottom:14px' }, on ? pill('Running') : pill(vm ? vm.status : 'Not created', 'off'), vm ? h('span', { class: 'muted' }, `${vm.cpus} CPU · ${vm.memory_gib} GiB RAM · ${vm.disk_gib} GiB disk · ${vm.runtime}`) : null),
    h('div', { class: 'actions' }, on ? [B('Stop', b => run('vm-stop', {}, { button: b, label: 'Stop Docker', confirm: { title: 'Stop Docker?', body: 'All running containers stop.', ok: 'Stop', danger: true } }), { icon: 'stop' }), B('Restart', b => run('vm-restart', {}, { button: b, label: 'Restart Docker', confirm: { title: 'Restart Docker?', ok: 'Restart' } }), { icon: 'restart' })] : B('Start', b => run('vm-start-current', {}, { button: b, label: 'Start Docker' }), { cls: 'primary', icon: 'play' })),
    h('h3', { style: 'margin:20px 0 10px' }, 'Resources'), h('div', { class: 'fields' }, field('CPUs', cpu), field('Memory (GiB)', mem, ui.vmRam ? 'Suggested by Gemini' : null), field('Disk (GiB)', disk, 'Can grow, not shrink')), B('Apply…', apply, { cls: ui.vmRam ? 'primary' : '' })]));
  const m = mg.settings;
  const hour = h('select', {}, [[-1, 'Off'], ...Array.from({ length: 24 }, (_, i) => [i, String(i).padStart(2, '0') + ':00'])].map(([a, b]) => h('option', { value: a }, b))); hour.value = m.maint_hour;
  const level = h('select', {}, [['memory', 'Free memory only'], ['standard', 'Memory + build cache + untagged images'], ['complete', 'Complete cleanup (keeps volumes)']].map(([a, b]) => h('option', { value: a }, b))); level.value = m.maint_level;
  root.append(h('div', { class: 'grid2' },
    card('Maintenance', [h('div', { class: 'actions', style: 'margin-bottom:16px' }, B('Free memory now', freeMemory, { cls: 'primary', icon: 'bolt' }), B('Clean up…', cleanupModal, { icon: 'eraser' }), B('Complete cleanup…', () => cleanupModal('all'), { cls: 'danger', icon: 'trash' })),
      h('div', { class: 'fields' }, field('Daily at', hour), field('Do', level)), B('Save schedule', b => run('memguard-settings', { settings: { maint_hour: hour.value, maint_level: level.value } }, { button: b, label: 'Save schedule', success: 'Schedule saved' }))]),
    card('Notifications', [toggleRow('Notify me', 'Out-of-memory kills, failed health checks and failed builds.', ev.settings.notify, v => run('events-settings', { notify: v }, { label: 'Notifications', refresh: false, success: 'Saved' })), toggleRow('Auto-heal unhealthy containers', 'Restart on failed health checks, at most 3 times an hour.', ev.settings.auto_heal, v => run('events-settings', { auto_heal: v }, { label: 'Auto-heal', refresh: false, success: 'Saved' }))])));
}
async function remoteSettings(root) {
  const r = await call('remote-status'); if (!r.ok) return root.append(errorBox(r));
  const ts = r.tailscale, host = ts.short || ts.dns || ts.ip;
  root.append(card('Tailscale', [h('div', { class: 'actions', style: 'margin-bottom:12px' }, ts.running ? pill('Tailscale connected') : pill(ts.installed ? 'Tailscale not connected' : 'Tailscale not installed', 'off'), r.listening ? pill('Remote access on', 'info') : pill('Remote access off', 'off'), ts.login ? h('span', { class: 'muted' }, ts.login) : null),
    !ts.installed ? h('p', {}, 'Install Tailscale on this Mac and your iPad and sign in to the same account.') : !ts.running ? h('p', {}, 'Open Tailscale on this Mac and sign in.') : null,
    r.error ? h('p', { style: 'color:var(--red);margin-top:8px' }, r.error) : null,
    IS_REMOTE ? h('p', { class: 'hint' }, 'You are connected remotely. These settings can only be changed on the Mac.') : h('div', { class: 'actions', style: 'margin-top:12px' }, r.listening ? B('Turn off', b => run('remote-disable', {}, { button: b, label: 'Remote access', confirm: { title: 'Turn off remote access?', body: 'Paired devices lose access until you turn it on again.', ok: 'Turn off', danger: true } }), { cls: 'danger' }) : B('Turn on remote access', b => run('remote-enable', {}, { button: b, label: 'Remote access', success: 'Remote access is on' }), { cls: 'primary', disabled: !ts.running })),
    h('p', { class: 'hint' }, 'Only devices on your own Tailscale account can connect, and each one pairs once.')]));
  if (r.listening && r.pair_url) {
    const link = h('input', { readOnly: true, value: r.pair_url, class: 'mono' });
    root.append(card('Pair your iPad', [h('ol', { style: 'margin:0 0 14px;padding-left:20px;color:var(--text-2);line-height:1.8' }, h('li', {}, 'Install Tailscale on the iPad and sign in with the same account.'), h('li', {}, 'Copy this link and open it in Safari on the iPad (AirDrop or Universal Clipboard work).'), h('li', {}, 'In Safari tap Share → Add to Home Screen.')), link,
      h('div', { class: 'actions', style: 'margin-top:12px' }, B('Copy link', () => navigator.clipboard.writeText(r.pair_url).then(() => toast('Pairing link copied', 'ok'), () => { link.select(); toast('Press ⌘C to copy') }), { cls: 'primary', icon: 'copy' }), B('New link (unpair all)', b => run('remote-rotate', {}, { button: b, label: 'New pairing link', confirm: { title: 'Create a new pairing link?', body: 'Every paired device must pair again.', ok: 'Create', danger: true } }), { cls: 'ghost' })),
      h('p', { class: 'hint' }, 'Treat the link like a password. Paired devices stay signed in for 30 days.')]));
  }
  if (ts.running) {
    const port = h('input', { placeholder: '8080' });
    root.append(card('Open container apps on the iPad', [r.shared_ports.length ? h('div', { style: 'margin-bottom:12px' }, r.shared_ports.map(p => h('div', { class: 'attn' }, h('div', { class: 'ic info' }, ic('external')), h('div', { class: 'tx' }, h('b', {}, 'Port ' + p), h('small', {}, `http://${host}:${p}`)), IS_REMOTE ? null : B('Stop sharing', b => run('remote-unshare', { port: p }, { button: b, label: 'Stop sharing ' + p }), { cls: 'sm danger' })))) : h('p', { class: 'muted', style: 'margin-bottom:12px' }, 'No ports shared yet.'),
      IS_REMOTE ? null : h('div', { class: 'actions' }, h('div', { style: 'width:140px' }, port), B('Share port', b => run('remote-share', { port: port.value }, { button: b, label: 'Share port ' + port.value }), { cls: 'primary' })),
      h('p', { class: 'hint' }, 'Shared ports are reachable by every device on your tailnet; the app\'s own login is their only protection.')]));
  }
  if (ts.devices.length) root.append(card('Your devices', ts.devices.map(d => h('div', { class: 'attn' }, h('div', { class: 'ic ' + (d.online ? 'good' : 'info') }, ic('phone')), h('div', { class: 'tx' }, h('b', {}, d.name), h('small', {}, (d.os || '') + (d.online ? ' · online' : ' · offline')))))));
}

/* ───────── Practice: floci cloud emulators (AWS, Azure, GCP) ───────── */
const CLOUD_LOOK = { aws: ['#ff9900', '#fff4e0', '530 MB'], az: ['#0078d4', '#e5f1fb', '220 MB'], gcp: ['#34a853', '#e6f6ee', '320 MB'] };
const copyText = (t, what = 'Copied') => navigator.clipboard.writeText(t).then(() => toast(what, 'ok'), () => toast('Copy not allowed here', 'bad'));
function cloudDrawer(c, tab) {
  openDrawer({
    title: c.label + ' emulator', sub: `${c.endpoint} · container ${c.container}`, tab,
    badge: pill(!c.running ? 'Stopped' : c.ready ? 'Running' : 'Starting…', !c.running ? 'off' : c.ready ? 'good' : 'warn'),
    tabs: [
      { id: 'connect', label: 'Connect', render: async body => {
        const r = await call('cloud-env', { cloud: c.id }); const env = r.ok ? r.output : c.env.map(e => 'export ' + e).join('\n');
        body.append(h('p', { style: 'margin-bottom:10px' }, 'Run this in Terminal (or put it in your test setup). Your tools and SDKs then talk to the emulator instead of the real cloud. The keys are fake; nothing reaches a real account.'),
          h('div', { class: 'cmd-line' }, h('code', {}, `eval "$(floci ${c.id} env)"`), B('', () => copyText(`eval "$(floci ${c.id} env)"`, 'Command copied'), { cls: 'sm ghost icon', icon: 'copy', title: 'Copy' })),
          h('h3', { style: 'margin:16px 0 8px' }, 'What that sets'), h('pre', {}, env),
          h('h3', { style: 'margin:16px 0 8px' }, 'Try it'), commandList(c.try.filter(x => !x.startsWith('eval')).map(x => ({ c: x })), h, x => B('', () => copyText(x, 'Command copied'), { cls: 'sm ghost icon', icon: 'copy', title: 'Copy' })));
      } },
      { id: 'services', label: `Services${c.services.length ? ' (' + c.services.length + ')' : ''}`, render: body => {
        if (!c.running) return body.append(empty('cloud', 'Emulator is stopped', 'Start it to see which services are available.'));
        body.append(h('p', { style: 'margin-bottom:12px' }, `These ${c.label} services answer at ${c.endpoint}. Use them with the normal ${c.id === 'aws' ? 'aws CLI and AWS SDKs' : c.id === 'az' ? 'Azure SDKs and az CLI' : 'Google Cloud client libraries'}.`),
          h('div', { class: 'chips' }, c.services.map(s => h('span', { class: 'pill plain' }, s))));
      } },
      { id: 'logs', label: 'Logs', render: async body => {
        const pre = h('pre', { class: 'tall' }, 'Loading…'); body.append(pre);
        const r = await call('cloud-logs', { cloud: c.id }); pre.textContent = r.ok ? (r.output || '(no output yet)') : (r.error || 'No logs');
      } },
    ] });
}
async function viewClouds(root, args = []) {
  root.append(pageHead('Cloud emulators', 'Practice with AWS, Azure and Google Cloud on this Mac. Each is one small container (floci) inside your Docker VM. Nothing touches a real cloud account and nothing costs money.'));
  const [st, vm] = await Promise.all([call('cloud-status'), call('vm-info')]);
  if (!st.ok) return root.append(errorBox(st));
  const clouds = st.clouds || [], running = clouds.filter(c => c.running);
  root.append(h('div', { class: 'toolbar' }, h('span', { class: 'muted' }, st.cli ? `floci CLI ${st.cli}` : 'floci CLI not installed'), h('span', { class: 'grow' }),
    running.length < 3 ? B('Start all', b => { clouds.filter(c => !c.running).forEach(c => run('cloud-start', { cloud: c.id }, { label: 'Start ' + c.label, success: c.label + ' emulator started' })) }, { cls: 'sm', icon: 'play' }) : null,
    running.length ? B('Stop all', () => running.forEach(c => run('cloud-stop', { cloud: c.id }, { label: 'Stop ' + c.label, success: c.label + ' emulator stopped' })), { cls: 'sm', icon: 'stop' }) : null));
  if (!st.cli) root.append(card(null, h('div', { class: 'attn' }, h('div', { class: 'ic info' }, ic('info')), h('div', { class: 'tx' }, h('b', {}, 'Optional: install the floci command'), h('small', {}, 'Start and stop work without it. Install it for "Reset" and for eval "$(floci aws env)" in Terminal: brew install floci-io/floci/floci')))));
  const grid = h('div', { class: 'grid3' });
  clouds.forEach(c => {
    const [col, soft, size] = CLOUD_LOOK[c.id];
    const state = !c.exists ? ['Not started yet', 'off'] : !c.running ? ['Stopped', 'off'] : c.ready ? ['Running', 'good'] : ['Starting…', 'warn'];
    const start = b => run('cloud-start', { cloud: c.id }, { button: b, label: 'Start ' + c.label, success: c.label + ' emulator is running' });
    grid.append(card(null, [
      h('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap' },
        h('div', { class: 'cloud-logo', style: `background:${soft};color:${col}` }, ic('cloud')), h('h2', { style: 'cursor:pointer', onclick: () => c.exists && cloudDrawer(c) }, c.label), pill(...state),
        c.exists && !c.private ? pill('Open to your network', 'warn') : null),
      h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px' },
        h('div', { class: 'kv' }, h('span', {}, 'Endpoint'), h('b', { class: 'mono', style: 'font-size:12.5px;white-space:nowrap' }, ':' + c.port)),
        h('div', { class: 'kv' }, h('span', {}, 'Memory'), h('b', {}, c.memory || '—')),
        h('div', { class: 'kv' }, h('span', {}, 'Services'), h('b', {}, c.running && c.services.length ? String(c.services.length) : '—'))),
      h('label', { class: 'check', style: 'margin:0 0 12px;padding:0' }, sw(c.persist, v => run('cloud-persist', { cloud: c.id, on: v }, { label: (v ? 'Keep ' : 'Stop keeping ') + c.label + ' data', success: v ? `${c.label} data is now kept between restarts` : `Every ${c.label} start is now a clean cloud` })),
        h('div', {}, 'Keep data between restarts', h('small', {}, c.persist ? `Saved in the ${c.volume} volume.` : 'Off: every start is a clean, empty cloud.'))),
      !c.image_present ? h('p', { class: 'hint', style: 'margin:-4px 0 10px' }, `First start downloads the image (about ${size}).`) : null,
      c.exists && !c.private ? h('p', { class: 'hint', style: 'margin:-4px 0 10px;color:var(--warn,#b26a00)' }, 'Started by "floci start", so it listens on every network interface. Start it here to make it private to this Mac (your data is kept).') : null,
      h('div', { class: 'actions' },
        c.running && c.private ? B('Stop', b => run('cloud-stop', { cloud: c.id }, { button: b, label: 'Stop ' + c.label, success: c.label + ' emulator stopped' }), { cls: 'sm', icon: 'stop' })
          : B(c.exists && !c.private ? 'Make private' : 'Start', start, { cls: 'primary sm', icon: 'play' }),
        B('Connect', () => cloudDrawer(c, 'connect'), { cls: 'sm ghost', icon: 'logs' }),
        c.exists ? moreBtn([
          { label: 'Copy env command', icon: 'copy', fn: () => copyText(`eval "$(floci ${c.id} env)"`, 'Command copied') },
          { label: 'Services', icon: 'layers', fn: () => cloudDrawer(c, 'services') }, { label: 'Logs', icon: 'logs', fn: () => cloudDrawer(c, 'logs') }, '-',
          { label: 'Reset: delete every resource…', icon: 'restart', danger: true, fn: () => run('cloud-reset', { cloud: c.id }, { label: 'Reset ' + c.label, success: c.label + ' emulator is empty again', confirm: { title: `Reset the ${c.label} emulator?`, body: 'Every bucket, queue, table and other resource in it is deleted. The emulator keeps running.', ok: 'Reset', danger: true } }) },
          { label: 'Remove emulator and its data…', icon: 'trash', danger: true, fn: () => run('cloud-remove', { cloud: c.id }, { label: 'Remove ' + c.label, success: c.label + ' emulator removed', confirm: { title: `Remove the ${c.label} emulator?`, body: `Deletes its container and its data volume (${c.volume}). The image stays, so starting again is quick.`, ok: 'Remove', danger: true } }) }]) : null)]));
  });
  root.append(grid);
  const gib = vm.vm && vm.vm.memory_gib;
  root.append(card('How to use them', h('div', { class: 'guide' },
    h('section', {}, h('h3', {}, '1. Start a cloud'), h('p', {}, 'Press Start. The emulator answers on localhost only, so other computers cannot reach it. By default each start is a clean, empty cloud. Turn on "Keep data between restarts" to keep buckets, tables and queues in a Docker volume (on your external drive, with the rest of Docker).')),
    h('section', {}, h('h3', {}, '2. Point your tools at it'), h('p', {}, 'Open Connect and copy the eval command into Terminal, or set the same variables in your tests. The aws CLI, AWS SDKs, Google Cloud client libraries and Azure SDKs then use the emulator.')),
    h('section', {}, h('h3', {}, '3. Start clean whenever you like'), h('p', {}, 'Reset deletes every resource but keeps the emulator running. With Keep data on, back up the data volume on the Volumes page to save a known state.')),
    h('section', {}, h('h3', {}, 'Memory'), h('p', {}, `Idle, each emulator uses only about 15–60 MB. Services that start their own containers (Lambda, databases, Kubernetes) need much more.${gib ? ` Docker currently has ${gib} GiB.` : ''}`)))));
  const deep = args[0] && clouds.find(c => c.id === args[0]);
  if (deep && deep.exists && !drawer) setTimeout(() => cloudDrawer(deep, args[1] || 'connect'), 0);
}

/* ───────── router, nav, live, palette ───────── */
const VIEWS = [
  { id: 'home', label: 'Home', icon: 'home', render: viewHome, live: true },
  { id: 'containers', label: 'Containers', icon: 'box', render: viewContainers, live: true },
  { id: 'images', label: 'Images', icon: 'layers', render: viewImages },
  { id: 'volumes', label: 'Volumes', icon: 'db', render: viewVolumes },
  { id: 'builds', label: 'Builds', icon: 'hammer', render: viewBuilds, live: true },
  { id: 'projects', label: 'Projects', icon: 'compose', render: viewProjects },
  { id: 'kubernetes', label: 'Kubernetes', icon: 'k8s', render: viewKube, live: true },
  { id: 'memory', label: 'Memory', icon: 'chip', render: viewMemory, live: true },
  { id: 'disk', label: 'Disk', icon: 'disk', render: viewDisk },
  { heading: 'Practice' },
  { id: 'clouds', label: 'Cloud emulators', icon: 'cloud', render: viewClouds, live: true },
  'sep',
  { id: 'learn', label: 'How it works', icon: 'info', render: viewLearn },
  { id: 'activity', label: 'Activity', icon: 'bell', render: viewActivity, live: true },
  { id: 'settings', label: 'Settings', icon: 'gear', render: viewSettings },
];
const go = path => { if (location.hash === '#/' + path) refresh(); else location.hash = '#/' + path };
function route() { const [id, ...args] = (location.hash.replace(/^#\/?/, '') || 'home').split('/').map(decodeURIComponent); return { id: VIEWS.some(v => v.id === id) ? id : 'home', args } }
let seq = 0;
async function refresh(silent) {
  const n = ++seq, { id, args } = route(), v = VIEWS.find(x => x.id === id);
  document.querySelectorAll('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.id === id));
  document.title = v.label + ' · Colima Control';
  const root = h('div', { id: 'view' });
  viewTimers.forEach(clearInterval); viewTimers = [];
  if (!silent) progress(true);
  try { await v.render(root, args) } catch (e) { root.append(errorBox(e)) }
  if (!silent) progress(false);
  if (n !== seq) return;
  const topic = { home: 'overview', containers: 'run', images: 'run', volumes: 'backups', builds: 'builds', projects: 'projects', kubernetes: 'kubernetes', clouds: 'clouds', memory: 'memory', disk: 'disk', activity: 'events' }[id] || (id === 'settings' && { storage: 'storage', remote: 'remote', ai: 'ai', general: 'start' }[args[0] || 'general']);
  const headActs = topic && root.querySelector('.page-head');
  if (headActs) { let a = headActs.querySelector('.actions'); if (!a) { a = h('div', { class: 'actions' }); headActs.append(a) } a.prepend(B('How it works', () => go('learn/' + topic), { cls: 'ghost', icon: 'info' })) }
  $('#view').replaceWith(root);
}
let lastRoute = '';
window.addEventListener('hashchange', () => { const r = route(); if (r.id + r.args.join('/') !== lastRoute) { closeDrawer(); window.scrollTo(0, 0) } lastRoute = r.id + r.args.join('/'); refresh() });
let live = (() => { try { return localStorage.getItem('live') !== '0' } catch { return true } })();
function setLive(v) { live = v; try { localStorage.setItem('live', v ? '1' : '0') } catch { } $('#liveBtn').classList.toggle('on', v) }
setInterval(() => {
  const { id, args } = route(), v = VIEWS.find(x => x.id === id);
  if (!live || !v.live || document.hidden || document.querySelector('.modal,.menu,.palette') || (id === 'builds' && args.length)) return;
  const a = document.activeElement; if (a && $('#view').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  if ($('#view [data-keep]')) return;  // a view is showing a result it must keep (e.g. a Gemini answer)
  refresh(true);
}, 10000);
setInterval(() => { if (!document.hidden) refreshEngine() }, 30000);

function openPalette() {
  if (document.querySelector('.palette')) return;
  const scrim = h('div', { class: 'scrim palette-scrim' }), input = h('input', { placeholder: 'Search pages, containers, workflows, or type a command…', 'aria-label': 'Command' }), list = h('div', { class: 'list' }), box = h('div', { class: 'palette' }, input, list);
  const cmds = [
    ...VIEWS.filter(v => v.id).map(v => ({ g: 'Go to', label: v.label, icon: v.icon, fn: () => go(v.id) })),
    { g: 'Actions', label: engine.ok ? 'Stop Docker' : 'Start Docker', icon: engine.ok ? 'stop' : 'play', fn: () => engine.ok ? run('vm-stop', {}, { label: 'Stop Docker', confirm: { title: 'Stop Docker?', body: 'All running containers stop.', ok: 'Stop', danger: true } }) : run('vm-start-current', {}, { label: 'Start Docker' }) },
    { g: 'Actions', label: 'Restart Docker', icon: 'restart', fn: () => run('vm-restart', {}, { label: 'Restart Docker', confirm: { title: 'Restart Docker?', ok: 'Restart' } }) },
    { g: 'Actions', label: 'Free VM memory', icon: 'bolt', fn: () => freeMemory() }, { g: 'Actions', label: 'Clean up…', icon: 'eraser', fn: () => cleanupModal() }, { g: 'Actions', label: 'Return disk space to macOS', icon: 'disk', fn: () => returnSpace() },
    { g: 'Actions', label: 'Run a container…', icon: 'play', fn: () => runContainerModal() }, ...['aws', 'az', 'gcp'].map(id => ({ g: 'Practice', label: `Start the ${{ aws: 'AWS', az: 'Azure', gcp: 'GCP' }[id]} emulator`, icon: 'cloud', fn: () => run('cloud-start', { cloud: id }, { label: 'Start ' + id }) })), { g: 'Actions', label: 'Pull an image…', icon: 'download', fn: pullModal }, { g: 'Actions', label: 'New volume…', icon: 'db', fn: () => newVolumeModal() }, { g: 'Actions', label: 'New Kubernetes cluster…', icon: 'k8s', fn: () => newClusterModal() }, { g: 'Actions', label: 'Storage & external drives', icon: 'disk', fn: () => go('settings/storage') },
    { g: 'Actions', label: 'New build workflow', icon: 'plus', fn: () => go('builds/new') }, { g: 'Actions', label: 'Ask Gemini about memory', icon: 'sparkles', fn: () => go('memory/ai') },
    { g: 'Actions', label: 'Show command output', icon: 'logs', fn: openOutput },
    ...TOPICS.map(t => ({ g: 'How it works', label: t.title, icon: t.icon, fn: () => go('learn/' + t.id) })), { g: 'How it works', label: 'Command reference (all commands)', icon: 'logs', fn: () => go('learn/commands') }, { g: 'Actions', label: live ? 'Turn live refresh off' : 'Turn live refresh on', icon: 'restart', fn: () => setLive(!live) },
    ...cache.workflows.map(w => ({ g: 'Run workflow', label: w.name, icon: 'hammer', fn: () => runWorkflow(w.name) })),
    ...cache.containers.map(c => ({ g: 'Containers', label: c.Names, icon: 'box', hint: c.State, fn: () => openContainer(c.Names) })),
    ...cache.projects.map(p => ({ g: 'Projects', label: p, icon: 'compose', fn: () => go('projects/' + p) })),
  ];
  let sel = 0, shown = [];
  const close = () => { scrim.remove(); box.remove() };
  const draw = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = cmds.filter(c => words.every(w => (c.g + ' ' + c.label).toLowerCase().includes(w))).slice(0, 40);
    sel = Math.min(sel, Math.max(0, shown.length - 1)); list.replaceChildren(); let g = '';
    shown.forEach((c, i) => { if (c.g !== g) { g = c.g; list.append(h('div', { class: 'group' }, g)) } const it = h('div', { class: 'item' + (i === sel ? ' on' : '') }, ic(c.icon), h('span', {}, c.label), c.hint ? h('span', { class: 'k' }, c.hint) : null); it.onclick = () => { close(); c.fn() }; it.onmousemove = () => { if (sel !== i) { sel = i; draw() } }; list.append(it) });
    if (!shown.length) list.append(h('div', { class: 'group' }, 'No results'));
    const on = list.querySelector('.on'); on && on.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { sel = 0; draw() });
  input.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); draw(); e.preventDefault() } else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault() } else if (e.key === 'Enter' && shown[sel]) { close(); shown[sel].fn() } else if (e.key === 'Escape') { e.stopPropagation(); close() } });
  scrim.onclick = close; document.body.append(scrim, box); draw(); input.focus();
}
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette() }
  else if (e.key === 'Escape') { if (document.querySelector('.menu')) closeMenu(); else if (drawer && !document.querySelector('.modal,.palette')) closeDrawer() }
  else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { const s = document.querySelector('#view .search input'); if (s) { e.preventDefault(); s.focus() } }
});

/* nav + init */
function buildNav() {
  const nav = $('#nav');
  VIEWS.forEach(v => { if (v === 'sep') return nav.append(h('div', { class: 'sep' })); if (v.heading) return nav.append(h('div', { class: 'nav-head' }, v.heading)); const a = h('a', { class: 'nav-item', href: '#/' + v.id, title: v.label }, ic(v.icon), h('span', {}, v.label)); a.dataset.id = v.id; nav.append(a) });
}
// Kept for the native macOS menu bar (main.swift calls act()).
window.act = (action, params = {}, warning = '') => run(action, params, { label: action, confirm: warning ? { title: 'Are you sure?', body: warning, ok: 'Continue', danger: true } : null });
buildNav();
$('#paletteBtn').onclick = openPalette;
$('#enginePill').onclick = () => go('settings');
$('#outputBtn').onclick = openOutput;
$('#liveBtn').onclick = () => { setLive(!live); toast(live ? 'Live refresh on (every 10 s)' : 'Live refresh off') };
setLive(live); updateFoot();
lastRoute = route().id + route().args.join('/');
refreshEngine().then(() => refresh());
