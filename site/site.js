/* Colima Control website: icons, navigation, reveal-on-scroll, install tabs, copy buttons and the workflow demo. */
'use strict';
I.grid = I.grid || '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>';
function fillIcons(root = document) { root.querySelectorAll('i[data-ic]').forEach(el => { const s = ic(el.dataset.ic); s.removeAttribute('width'); s.removeAttribute('height'); el.replaceWith(s) }) }
fillIcons();

const meta = window.SITE_META || {};
const set = (id, t) => { const e = document.getElementById(id); if (e && t) e.textContent = t };
set('ver', meta.version && 'v' + meta.version); set('testCount', meta.tests && String(meta.tests));
set('metaMac', meta.version && `Version ${meta.version} · built ${meta.built}`);

const nav = document.getElementById('nav');
const onScroll = () => nav && nav.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
const menuBtn = document.getElementById('menuBtn'), menu = document.getElementById('menu');
if (menuBtn) { menuBtn.onclick = () => menu.classList.toggle('open'); menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => menu.classList.remove('open'))) }

const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: .12 }) : null;
document.querySelectorAll('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 3) * 80 + 'ms'; io ? io.observe(el) : el.classList.add('in') });

/* install tabs */
function openPanel(id) {
  document.querySelectorAll('.os-tabs button').forEach(b => b.classList.toggle('on', b.dataset.panel === id));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === id));
}
document.querySelectorAll('.os-tabs button').forEach(b => b.onclick = () => openPanel(b.dataset.panel));
document.querySelectorAll('[data-open]').forEach(a => a.addEventListener('click', () => openPanel(a.dataset.open)));

/* copy buttons on code blocks (comments are not copied) */
document.querySelectorAll('.code').forEach(c => {
  const b = document.createElement('button'); b.className = 'copy'; b.type = 'button'; b.textContent = 'Copy';
  b.onclick = async () => {
    const clone = c.cloneNode(true); clone.querySelectorAll('.copy,.c').forEach(x => x.remove());
    const text = clone.textContent.split('\n').map(l => l.replace(/\s+$/, '')).filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied ✓' } catch { b.textContent = 'Select & copy' }
    setTimeout(() => b.textContent = 'Copy', 1600);
  };
  c.append(b);
});

/* workflow demo */
const stages = [...document.querySelectorAll('#stages .stage')], log = document.getElementById('log'), track = document.getElementById('track');
const LINES = [
  ['$ git pull', 'Already up to date.'], ['$ docker build -t my-app:candidate .', '[+] Building 8.4s (12/12) FINISHED'],
  ['$ docker run --rm --network none my-app:candidate npm test', '✓ 42 tests passed'], ['$ docker push registry.local/my-app:1.4.0', '1.4.0: digest sha256:9f2c… size 1573'],
  ['$ docker compose up -d', '✔ Container my-app-web-1  Started'], ['GET http://127.0.0.1:8080/health', '200 OK in 240 ms: healthy'],
];
let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, step = 0, timer = null;
function line(cls, t) { const d = document.createElement('div'); d.className = cls; d.textContent = t; log.append(d); while (log.children.length > 9) log.firstChild.remove() }
function tick() {
  if (step === stages.length) { line('ok', '✓ Workflow finished: 6/6 steps in 21 s'); timer = setTimeout(() => { step = 0; log.textContent = ''; stages.forEach(s => s.className = 'stage'); track.style.width = '0'; tick() }, 3200); return }
  stages.forEach((s, i) => s.className = 'stage' + (i < step ? ' done' : i === step ? ' run' : ''));
  track.style.width = (step / stages.length * 100) + '%';
  line('cmd', LINES[step][0]);
  timer = setTimeout(() => { line('ok', LINES[step][1]); step++; track.style.width = (step / stages.length * 100) + '%'; if (step === stages.length) stages.forEach(s => s.className = 'stage done'); timer = setTimeout(tick, 650) }, 900);
}
if (log && stages.length) {
  if (reduce) { stages.forEach(s => s.className = 'stage done'); track.style.width = '100%'; LINES.forEach(([a, b]) => { line('cmd', a); line('ok', b) }) }
  else { const pio = 'IntersectionObserver' in window ? new IntersectionObserver(es => { if (es[0].isIntersecting && !timer) tick() }) : null; pio ? pio.observe(document.getElementById('pipe')) : tick() }
}
