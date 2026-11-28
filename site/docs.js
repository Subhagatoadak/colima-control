/* Docs page: renders every topic from the app's own learn.js (TOPICS, GUIDE, drawDiagram). */
'use strict';
(function () {
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); kids.flat().forEach(k => k != null && e.append(k instanceof Node ? k : document.createTextNode(k))); return e };
  const icon = n => { const s = ic(n); s.removeAttribute('width'); s.removeAttribute('height'); return s };
  const toc = document.getElementById('toc'), main = document.getElementById('docs');
  const LEG = [['user', 'You'], ['app', 'Colima Control'], ['mac', 'macOS'], ['vm', 'Linux VM / Docker'], ['data', 'Storage'], ['ext', 'Online service'], ['warn', 'Safety']];
  TOPICS.forEach(t => {
    toc.append(el('a', { href: '#' + t.id }, icon(t.icon), t.title));
    const d = drawDiagram(t, n => pick(n));
    const say = el('div', { class: 'say' }, 'Press Play to walk through it, or click any box.');
    const detail = el('p', { class: 'detail' }, 'Click a box to see what it does.');
    let i = -1, play = null;
    const show = k => { i = k; const s = t.steps[k]; d.highlight(s.n, s.e); say.textContent = `Step ${k + 1} of ${t.steps.length}: ${s.t}` };
    const stop = () => { clearInterval(play); play = null; pb.textContent = '▶ Play' };
    function pick(n) { stop(); d.svg.querySelectorAll('.node').forEach(g => g.classList.remove('sel')); d.highlight([n.id], d.edgesOf(n.id)); detail.replaceChildren(el('b', {}, n.label + ': '), n.d) }
    const pb = el('button', { class: 'btn sm primary', type: 'button' }, '▶ Play');
    pb.onclick = () => { if (play) return stop(); pb.textContent = '❚❚ Pause'; show((i + 1) % t.steps.length); play = setInterval(() => i + 1 >= t.steps.length ? stop() : show(i + 1), 2600) };
    const prev = el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Previous step' }, '←'); prev.onclick = () => { stop(); show(Math.max(0, i - 1)) };
    const next = el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Next step' }, '→'); next.onclick = () => { stop(); show(Math.min(t.steps.length - 1, i + 1)) };
    const reset = el('button', { class: 'btn sm', type: 'button' }, 'Reset'); reset.onclick = () => { stop(); i = -1; d.highlight(null, null); say.textContent = 'Press Play to walk through it, or click any box.'; detail.textContent = 'Click a box to see what it does.' };
    const legend = el('div', { class: 'legend' }, LEG.filter(([k]) => t.nodes.some(n => n.kind === k)).map(([k, l]) => el('span', { style: `--c:${KIND[k][0]}` }, l)));
    const guide = (GUIDE[t.id] || []).map(s => el('section', {}, el('h3', {}, s.h), (s.p || []).map(p => el('p', {}, p)), s.li ? el('ul', {}, s.li.map(x => el('li', {}, x))) : null));
    main.append(el('div', { class: 'doc', id: t.id },
      el('h2', {}, el('span', { class: 'ico' }, icon(t.icon)), t.title), el('p', { class: 'lead' }, t.summary),
      el('div', { class: 'diagram' }, el('div', { class: 'diagram-bar' }, say, pb, prev, next, reset), el('div', { class: 'diagram-canvas' }, d.svg), detail, legend),
      el('div', { class: 'guide' }, guide)));
  });
  // highlight the section in view
  const links = [...toc.querySelectorAll('a')];
  const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)) }), { rootMargin: '-30% 0px -60% 0px' });
  document.querySelectorAll('.doc').forEach(s => spy.observe(s));
  if (location.hash) setTimeout(() => { const t = document.querySelector(location.hash); t && t.scrollIntoView() }, 50);
})();
