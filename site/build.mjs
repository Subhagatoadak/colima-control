// Builds the website into _site/: copies the pages, reuses the app's own "How it works" content (learn.js)
// and icons (app.js), so the website docs and the in-app guide never drift apart.
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.resolve(root, process.argv[2] || '_site');
fs.mkdirSync(path.join(out, 'downloads'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'site'))) if (!f.endsWith('.mjs')) fs.copyFileSync(path.join(root, 'site', f), path.join(out, f));
for (const f of ['learn.js', 'icon.svg', 'favicon.svg', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, f), path.join(out, f));
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const icons = app.match(/^const I = \{[\s\S]*?^\};/m);
if (!icons) throw new Error('icon table not found in app.js');
fs.writeFileSync(path.join(out, 'icons.js'), `/* generated from app.js */\n${icons[0]}\nfunction ic(n){const t=document.createElement('template');t.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(I[n]||'')+'</svg>';return t.content.firstChild}\n`);
const ver = (fs.readFileSync(path.join(root, 'BuildNative.command'), 'utf8').match(/CFBundleVersion<\/key><string>([^<]+)/) || [])[1] || '1.0';
const tests = (fs.readFileSync(path.join(root, 'test_control.py'), 'utf8').match(/^\s+def test_/gm) || []).length;
fs.writeFileSync(path.join(out, 'meta.js'), `window.SITE_META=${JSON.stringify({ version: ver, tests, built: new Date().toISOString().slice(0, 10) })};\n`);
console.log(`site built in ${out} (v${ver}, ${tests} tests)`);
