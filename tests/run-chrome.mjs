// Chạy toàn bộ test trên Chrome headless: node tests/run-chrome.mjs [lọc theo tên] (HTML=... để thử file khác)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = path.resolve(process.env.HTML || path.join(root, 'AikPlayer.html')), only = process.argv[2] || '';
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
const fx = path.join(root, 'tests/fixtures'), sleep = ms => new Promise(r => setTimeout(r, ms));
const tmp = mkdtempSync(path.join(tmpdir(), 'aik-test-'));
for (const [d, f] of [['LỚP 6.123', 'that.mp3'], ['LỚP 6.45', 'that.mp3']]) {
  mkdirSync(path.join(tmp, 'BÀI NGHE', d), { recursive: true });
  copyFileSync(path.join(fx, f), path.join(tmp, 'BÀI NGHE', d, '92 - KET - CUP 5 - Test 3 - part 2 - nghe và điền từ.mp3'));
}
const mp3 = path.join(fx, 'that.mp3'), wma = path.join(fx, 'wma-doi-duoi.mp3'), folder = path.join(tmp, 'BÀI NGHE');

async function launch() {
  const prof = mkdtempSync(path.join(tmp, 'p-'));
  const ch = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--window-size=1100,760', 'about:blank'], { stdio: 'ignore' });
  let t;
  for (let i = 0; i < 100 && !t; i++) {
    await sleep(150);
    try {
      const port = readFileSync(prof + '/DevToolsActivePort', 'utf8').split('\n')[0];
      t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page');
    } catch { /* chưa mở xong */ }
  }
  const ws = new WebSocket(t.webSocketDebuggerUrl), waiting = new Map(), errors = [];
  await new Promise(r => { ws.onopen = r; });
  let id = 0;
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((ok, no) => {
    waiting.set(++id, d => d.error ? no(new Error(d.error.message)) : ok(d.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  const c = { send, ev, errors, close: () => { ws.close(); ch.kill(); } };
  c.load = async () => { await send('Page.navigate', { url: pathToFileURL(html).href }); await c.until(`typeof playIndex === 'function' && document.readyState === 'complete'`); };
  c.until = async (e, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(e).catch(() => false)) return true; await sleep(50); } return false; };
  c.files = async (list, sel = '#fileInput') => {
    const { root: doc } = await send('DOM.getDocument'), { nodeId } = await send('DOM.querySelector', { nodeId: doc.nodeId, selector: sel });
    await send('DOM.setFileInputFiles', { nodeId, files: list });
  };
  c.play = async list => { await c.files(list); await c.until('!loading && player.mode !== "none"'); await ev('player.paused && player.play()'); return c.until('player.currentTime > 0.15'); };
  c.key = async (key, code, modifiers = 0) => {
    const text = key === ' ' ? ' ' : key === 'Enter' ? '\r' : '';
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, modifiers,
      windowsVirtualKeyCode: { ' ': 32, Enter: 13, Tab: 9, Delete: 46, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key] || 0,
      ...(text && type === 'keyDown' ? { text } : {}) });
  };
  c.at = sel => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.x, r.width]; })()`);
  c.mouse = (type, x, y, clickCount = 1) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount });
  c.click = async (sel, n = 1) => { const [x, y] = await c.at(sel); for (let i = 1; i <= n; i++) { await c.mouse('mousePressed', x, y, i); await c.mouse('mouseReleased', x, y, i); } };
  c.drop = async (files, sel) => { const [x, y] = await c.at(sel); for (const type of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type, x, y, data: { items: [], files, dragOperationsMask: 1 } }); };
  c.size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  c.shot = async f => writeFileSync(f, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  return c;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || JSON.stringify(a);
const { cases } = await import('./ui-cases.mjs');
const jobs = [];
const pageNames = [...readFileSync(path.join(root, 'tests/page-tests.js'), 'utf8').matchAll(/^    '(.+?)': (?:async )?\(/gm)].map(m => m[1]);
for (const name of pageNames) jobs.push({ name, run: async c => {
  for (const f of ['wma-doi-duoi.mp3', 'that.mp3', 'video.mp4'])
    await c.ev(`(globalThis.FIX ||= {})[${JSON.stringify(f)}] = ${JSON.stringify(readFileSync(path.join(fx, f)).toString('base64'))}; 0`);
  await c.ev(readFileSync(path.join(root, 'tests/page-tests.js'), 'utf8') + ';0');
  const r = await c.ev(`runPageTests(${JSON.stringify('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$')})`);
  return r[0].ok || r[0].info;
} });
for (const [name, fn] of Object.entries(cases)) jobs.push({ name, run: c => fn(c, { mp3, wma, video: path.join(fx, 'video.mp4'), folder, tmp, sleep, same }) });
const todo = jobs.filter(j => new RegExp(only).test(j.name)), results = [];
const watchdog = setTimeout(() => { console.log('FAIL quá 150 giây'); process.exit(1); }, 150000);
await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => {
  const c = await launch();
  for (let j; (j = todo.shift());) {
    let r;
    try { await c.send('Emulation.clearDeviceMetricsOverride'); await c.load(); await c.ev('localStorage.clear()'); c.errors.length = 0; r = await Promise.race([j.run(c), sleep(25000).then(() => 'quá 25 giây')]); }
    catch (e) { r = 'lỗi: ' + e.message.slice(0, 200); }
    if (r === true && c.errors.length) r = 'trang văng lỗi: ' + c.errors[0].slice(0, 200);
    results.push(r === true); console.log(r === true ? 'PASS' : 'FAIL', j.name, r === true ? '' : '-> ' + (typeof r === 'string' ? r : JSON.stringify(r)));
  }
  c.close();
}));
clearTimeout(watchdog);
console.log(`${results.filter(Boolean).length} pass, ${results.filter(x => !x).length} fail`);
await sleep(500);
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows còn giữ file, để hệ thống dọn */ }
if (results.length < (only ? 1 : 60)) { console.log('FAIL chỉ chạy được ' + results.length + ' test'); process.exit(1); }
process.exit(results.every(Boolean) ? 0 : 1);
