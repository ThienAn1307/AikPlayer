// Mở app thật, nạp một file WMA bị đổi đuôi .mp3 và kiểm tra có tiếng, đúng thời lượng.
// Dùng: node scripts/smoke.mjs <file chạy của app> [tham số...]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = 9333, SECONDS = 5;
const fixture = path.resolve('tests/fixtures/wma-doi-duoi.mp3');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const [bin, ...args] = process.argv.slice(2);
const app = spawn(bin, [...args, `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'aik-'))}`], { stdio: 'inherit' });
app.on('error', e => finish('không mở được app: ' + e.message));
app.on('exit', code => finish('app tự thoát, mã ' + code));
const watchdog = setTimeout(() => finish('quá 90 giây'), 90000);

let done = false;
function finish(error) {
  if (done) return;
  done = true;
  clearTimeout(watchdog);
  console.log(error ? 'FAIL ' + error : 'PASS app mở được và phát được WMA');
  app.kill();
  setTimeout(() => process.exit(error ? 1 : 0), 500);
}

async function main() {
  let page;
  while (!page && !done) {
    await sleep(300);
    try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page' && t.url.includes('AikPlayer.html')); }
    catch { /* app chưa mở xong */ }
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
  const send = (method, params = {}) => new Promise((res, rej) => {
    waiting.set(++id, d => d.error ? rej(new Error(d.error.message)) : res(d.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };

  while (!done && !await evaluate(`document.readyState === 'complete' && typeof playIndex === 'function'`)) await sleep(100);
  const { root } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#fileInput' });
  await send('DOM.setFileInputFiles', { nodeId, files: [fixture] });
  let peak = 0, s;
  for (let i = 0; i < 40 && !(peak > 0.01 && s.time > 0.5); i++) {
    await sleep(100);
    s = await evaluate(`(() => {
      const a = new Float32Array(256);
      if (engine.analyser) engine.analyser.getFloatTimeDomainData(a);
      return { mode: player.mode, time: player.currentTime, duration: player.duration, worklet: engine.worklet,
        sampleRate: engine.ctx && engine.ctx.sampleRate, peak: Math.max(...a.map(Math.abs)) };
    })()`);
    peak = Math.max(peak, s.peak);
  }
  console.log(process.platform, process.arch, JSON.stringify({ ...s, peak }));
  if (process.env.SMOKE_SHOT)
    writeFileSync(process.env.SMOKE_SHOT, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  if (s.mode !== 'engine') return finish('không giải mã được WMA');
  if (Math.abs(s.duration - SECONDS) > 0.3) return finish('sai thời lượng');
  if (!(peak > 0.01)) return finish('không có tiếng');
  if (!(s.time > 0.5)) return finish('thời gian không chạy');
  finish();
}
main().catch(e => finish(e.message));
