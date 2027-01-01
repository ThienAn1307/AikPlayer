// Test chạy NGAY TRONG trang, nên dùng chung được cho Chrome (tests/run-chrome.mjs) và WKWebView của app macOS.
// Người gọi nạp sẵn globalThis.FIX = { 'tên file': base64 }. Trả về [{ name, ok, info }].
globalThis.runPageTests = async only => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(30); } return false; };
  const fixture = (key, name = key) => new File([Uint8Array.from(atob(FIX[key]), c => c.charCodeAt(0))], name);
  const wav = (name, sec, freq = 440, sr = 22050) => {
    const n = Math.round(sec * sr), b = new DataView(new ArrayBuffer(44 + n * 2));
    const s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true);
    b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true);
    b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, 9000 * Math.sin(2 * Math.PI * freq * i / sr), true);
    return new File([b.buffer], name);
  };
  const peak = () => { const a = new Float32Array(256); engine.analyser.getFloatTimeDomainData(a); return Math.max(...a.map(Math.abs)); };
  const loud = () => until(() => engine.analyser && peak() > 0.01);
  const state = () => ({ mode: player.mode, t: player.currentTime, d: player.duration, cur: current, n: playlist.length, paused: player.paused,
    ctx: engine.ctx && engine.ctx.state, name: $('trackName').textContent });
  const open = async (files, play = true) => { setPlaylist(files); await until(() => !loading); if (play && player.paused) player.play(); };
  const SR = 48000;
  const sine = (n, f) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin(2 * Math.PI * f * i / SR));
  const Stretch = typeof TimeStretch === 'function' ? TimeStretch : Wsola;
  const synth = (data, st, count) => {                 // chạy WSOLA không cần loa
    const w = new Stretch(SR, 1), pad = new Float32Array(data.length + SR / 10); pad.set(data); w.setData([pad], data.length);
    const s = Object.assign({ playing: true, rate: 1, stretch: true, a: -1, b: -1 }, st), out = new Float32Array(count);
    const run = (from, to) => { for (let i = from; i < to; i += 128) w.render([out.subarray(i, Math.min(to, i + 128))], Math.min(128, to - i), s); };
    return { w, s, out, run };
  };
  const max = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const step = x => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };

  const T = {
    'WMA đuôi mp3 có tiếng, đúng thời lượng': async () => { await open([fixture('wma-doi-duoi.mp3')]); return await loud() && Math.abs(player.duration - 4.97) < 0.1 && player.mode === 'engine' || state(); },
    'MP3 thật có tiếng': async () => { await open([fixture('that.mp3')]); return await loud() || state(); },
    'Dùng AudioWorklet': async () => { await open([wav('a.wav', 2)]); return engine.worklet || { secure: isSecureContext, origin }; },
    'Video phát được và có tiếng': async () => { await open([fixture('video.mp4')]); const ok = await loud(); await sleep(1700); return ok && document.querySelector('.video-mode') !== null && !/tiếng/.test($('osd').textContent) || [$('osd').textContent, state()]; },
    'Đổi về chậm không phát lại tiếng cũ': () => {
      const d = sine(SR * 3, 300); d.fill(0, 12000);            // từ mẫu 12000 trở đi là im lặng
      const { s, out, run } = synth(d, { rate: 0.7 }, SR);
      run(0, 9600); s.rate = 1; run(9600, 24000); s.rate = 0.7; run(24000, SR);
      const m = max(out.subarray(24000)); return m < 0.001 && max(out.subarray(0, 9600)) > 0.4 || m;
    },
    'Lặp A-B dừng đúng tại B': () => {
      const bad = [];
      for (const rate of [1, 0.7, 1.5]) {
        const d = new Float32Array(SR * 2); d.fill(0.1); d.fill(0.8, SR);   // từ B trở đi là tiếng lớn: lọt một mẫu là thấy
        const { s, out, run } = synth(d, { rate, a: SR / 2, b: SR - 40 }, SR * 3); run(0, SR * 3);
        const m = max(out); if (!(m > 0.09 && m < 0.12)) bad.push([rate, m]);
      }
      return !bad.length || bad;
    },
    'Lặp A-B khi phát chậm: cuối vòng không có tiếng tách': () => {
      const bad = [];
      for (const rate of [0.8, 0.7, 0.5]) for (const b of [30011, 31234, 33333, 35001]) {
        const { out, run } = synth(sine(SR * 2, 150), { rate, a: 9000, b }, SR * 2); run(0, SR * 2);
        if (step(out) > 0.03) bad.push([rate, b, step(out)]);      // bước tự nhiên của tiếng này là 0,011
      }
      return !bad.length || bad;
    },
    'Lặp A-B khi phát chậm: từ đứng sau B không làm hụt cuối đoạn': () => {
      const bad = [], B = 40000;
      for (const rate of [0.8, 0.7, 0.5]) {
        const d = sine(SR * 2, 440); d.fill(0, B); for (let i = 0; i < 900; i++) d[B + 441 + i] = 0.9 * Math.sin(i * i);
        const { out, run } = synth(d, { rate, a: 10000, b: B }, SR * 2);
        run(0, SR * 2);                                            // vòng đầu bắt đầu từ 0, nên cuối vòng là B / rate
        const at = Math.floor(B / rate), m = max(out.subarray(at - 700, at - 500)); if (m < 0.2) bad.push([rate, m]);
      }
      return !bad.length || bad;
    },
    'Chuyển từ chậm về 1.0× sát B: không lọt tiếng sau B': () => {
      const bad = [], B = 30000, d = new Float32Array(SR * 2);
      for (let i = 0; i < 900; i++) d[B - 1300 + i] = 0.1 * Math.sin(i * i) * Math.exp(-i / 200);
      d.fill(0.8, B);                                              // phụ âm ngay trước B, sau B là tiếng lớn
      for (let k = 0; k < 40; k++) {
        const { s, out, run } = synth(d, { rate: 0.5, a: 10000, b: B }, 80000), at = Math.floor((B * 2 - 9000) / 128 + k * 1.7) * 128;
        run(0, at); s.rate = 1; run(at, 80000);
        if (max(out) > 0.2) bad.push([k, max(out)]);
      }
      return !bad.length || bad;
    },
    'Phát chậm: phụ âm sau khoảng lặng vẫn bật rõ': () => {
      const bad = [], n = SR * 4;                                  // im có tiếng ù và xì nhẹ, rồi phụ âm + nguyên âm vào cùng lúc
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
      const d = Float32Array.from({ length: n }, (_, i) => 0.004 * rnd() + 0.004 * Math.sin(i * 0.031)), on = [];
      for (let k = 0; k < 9; k++) {
        const c = Math.round(SR * (0.3 + k * 0.4)); on.push(c);
        for (let i = 0; i < 7000; i++) { const e = Math.min(1, i / 60) * Math.exp(-i / 2500); let v = 0; for (let h = 1; h < 20; h++) v += Math.sin(i * 0.02 * h * (1 + k / 9) + h * k) / h; d[c + i] += e * (0.12 * v + 0.25 * rnd() * Math.exp(-i / 300)); }
      }
      const rise = (x, c, r) => { let best = -99; for (let at = c - r; at < c + r; at += 32) { let p = 1e-6, q = 1e-6; for (let i = 0; i < 220; i++) { p += x[at - 220 + i] ** 2; q += x[at + i] ** 2; } best = Math.max(best, 10 * Math.log10(q / p)); } return best; };
      for (const rate of [0.7, 0.5]) {
        const { out, run } = synth(d, { rate }, Math.floor(n / rate)); run(0, out.length);
        on.forEach((c, k) => { const loss = rise(d, c, 1500) - rise(out, Math.round(c / rate), 2200); if (loss > 4) bad.push([rate, k, Math.round(loss)]); });
      }
      return !bad.length || bad;
    },
    'Phát chậm: phụ âm bật không làm hụt nguyên âm đang ngân': () => {
      const bad = [];
      for (const rate of [0.8, 0.7, 0.5]) {
        const d = sine(SR * 3, 220); for (let i = 0; i < 300; i++) d[SR + i] += 0.45 * Math.sin(i * i) * Math.exp(-i / 60);
        const { out, run } = synth(d, { rate }, SR * 3); run(0, SR * 3);
        let low = 9; for (let i = 20000; i < Math.min(SR * 3, SR * 2 / rate) - 500; i += 200) low = Math.min(low, max(out.subarray(i, i + 220)));
        if (low < 0.35) bad.push([rate, low]);
      }
      return !bad.length || bad;
    },
    'Lặp, tua, dừng, đổi tốc độ không có tiếng tách': () => {
      const { w, s, out, run } = synth(sine(SR * 4, 200), { a: 1000, b: 13117 }, SR * 2);
      run(0, 30000); s.b = -1; run(30000, 40000); w.seek(70011); run(40000, 50000); s.playing = false; run(50000, 55000);
      s.playing = true; run(55000, 60000); s.rate = 0.8; run(60000, 75000); s.rate = 1; run(75000, SR * 2);
      const m = step(out); return m < 0.03 && max(out.subarray(75000)) > 0.4 || m;
    },
    'Phát chậm không rè: giữa các họa âm của giọng vẫn sạch': () => {
      const F = tau => 300 + 60 * Math.sin(5 * tau), voice = (n, rate) => { let ph = 0; return Float32Array.from({ length: n }, (_, i) => { ph += 2 * Math.PI * F(i / SR * rate) / SR; let v = 0; for (let h = 1; h < 14; h++) v += Math.sin(h * ph + h * h) / 14; return v * 0.5; }); };
      const level = (x, at, f) => { let c = 0, s = 0; for (let i = 0; i < 4096; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096), a = 2 * Math.PI * f * i / SR; c += x[at + i] * w * Math.cos(a); s += x[at + i] * w * Math.sin(a); } return 10 * Math.log10(c * c + s * s + 1e-6); };
      const noise = (x, rate) => { let sum = 0, n = 0; for (let at = SR / 2; at < SR * 2.5; at += 6000) for (let h = 3; h < 12; h++) { const f = F((at + 2048) / SR * rate); sum += level(x, at, (h + 0.5) * f) - level(x, at, h * f); n++; } return sum / n; };
      const out = [0.8, 0.7, 0.5].map(rate => { const y = synth(voice(SR * 3, 1), { rate }, SR * 3); y.run(0, SR * 3); return noise(y.out, rate) - noise(voice(SR * 3, rate), rate); });
      return out.every(x => x < 6) || out;
    },
    'Phát chậm vẫn rõ phụ âm bật': () => {
      const d = new Float32Array(SR * 3); for (let k = 0; k < 5; k++) for (let i = 0; i < 900; i++) d[SR * (0.3 + k * 0.5) + i | 0] = 0.6 * Math.sin(i * i) * Math.exp(-i / 180);
      const top = max(d), bad = [];
      for (const rate of [0.8, 0.7, 0.5]) {
        const { out, run } = synth(d, { rate }, SR * 3); run(0, SR * 3);
        for (let k = 0; k < 2; k++) {
          const c = SR * (0.3 + k * 0.5) / rate | 0, x = out.subarray(c - 4000, c + 4000), m = max(x), at = x.findIndex(v => Math.abs(v) > m * 0.5), pre = max(x.subarray(0, at - 250));
          if (m < top * 0.8 || pre > m * 0.1) bad.push([rate, k, m / top, pre / m]);
        }
      }
      return !bad.length || bad;
    },
    'Phát chậm hết đến mẫu cuối': () => {
      const d = new Float32Array(SR); d.fill(0.5, SR - 1200, SR);
      const { out, run } = synth(d, { rate: 0.8 }, SR * 1.5); run(0, SR * 1.5);
      return max(out) > 0.4 || max(out);
    },
    'Mở nhiều file: nạp sẵn bài đầu, chưa phát': async () => { setPlaylist([wav('1.wav', 2), wav('2.wav', 2)]); await until(() => !loading && player.mode === 'engine'); await sleep(200); return player.paused && player.duration > 1.9 && current === 0 || state(); },
    'Mở đúng một file: phát luôn': async () => { setPlaylist([wav('1.wav', 3)]); return await loud() || state(); },
    'Tua rồi đổi bài: đồng hồ bài mới vẫn chạy': async () => { await open([wav('1.wav', 3), wav('2.wav', 3)]); player.currentTime = 1; playIndex(1); return await until(() => current === 1 && player.currentTime > 0.3) || state(); },
    'Chế độ dừng: hết bài không nhảy bài': async () => { setMode('stop'); await open([wav('1.wav', 1), wav('2.wav', 3)]); const end = await until(() => player.paused); await sleep(400); return end && current === 0 && player.paused && player.currentTime > 0.9 || state(); },
    'Chế độ cả danh sách: tự sang bài sau': async () => { setMode('all'); await open([wav('1.wav', 1), wav('2.wav', 3)]); return await until(() => current === 1 && !player.paused && player.currentTime > 0.1) || state(); },
    'Chế độ lặp một bài': async () => { setMode('one'); await open([wav('1.wav', 1), wav('2.wav', 3)]); await sleep(1700); return current === 0 && !player.paused || state(); },
    'Gặp file hỏng khi phát cả danh sách: báo rồi bỏ qua': async () => {
      setMode('all'); await open([wav('1.wav', 1), new File(['hong'], '2.mp3'), wav('3.wav', 4)]);
      const seen = await until(() => /Không phát được/.test($('trackName').textContent), 4000);
      return seen && await until(() => current === 2 && !player.paused) || [seen, state()];
    },
    'Danh sách toàn file hỏng không chạy vòng mãi': async () => { setMode('all'); setPlaylist([new File(['x'], '1.mp3'), new File(['x'], '2.mp3')]); await sleep(300); next(true); await sleep(7000); const c = loadSeq; await sleep(3000); return loadSeq === c || 'vẫn đang chạy vòng'; },
    'Bấm Dừng lúc đang mở bài': async () => { const p = playIndexWith([wav('1.wav', 3)]); stopAll(); await p; await sleep(500); return player.mode === 'engine' && player.paused && !loading || state(); },
    'Đổi bài liên tục chỉ giải mã lần lượt': async () => {
      await open(Array.from({ length: 9 }, (_, i) => wav(i + '.wav', 20)), false);
      const real = engine.ctx.decodeAudioData; let now = 0, max = 0, total = 0;
      engine.ctx.decodeAudioData = function (b, ok, no) { total++; max = Math.max(max, ++now); return real.call(this, b, x => { now--; ok(x); }, e => { now--; no(e); }); };
      for (let i = 1; i < 9; i++) playIndex(i);
      await until(() => !loading); delete engine.ctx.decodeAudioData;
      return max === 1 && total <= 3 && current === 8 && Math.abs(player.duration - 20) < 0.1 || { max, total, ...state() };
    },
    'File quá dài không bị giải mã hết vào bộ nhớ': async () => {
      await engine.ensure(); let n = 0; engine.ctx.decodeAudioData = () => { n++; return Promise.reject(new Error('x')); };
      const r = await engine.load(wav('dai.wav', 1), () => true, 4000); delete engine.ctx.decodeAudioData; return r === false && n === 0 || [r, n];
    },
    'Video lặp A-B sát cuối không nhảy bài': async () => {
      setMode('all'); await open([fixture('video.mp4', '1.mp4'), wav('2.wav', 3)]); await until(() => player.currentTime > 0.1);
      player.currentTime = 3.2; pointA = 3; pointB = player.duration - 0.01; pushLoop(); await sleep(2500);
      return current === 0 && !player.paused || state();
    },
    'Mở nhầm danh sách thì hoàn tác được': async () => {
      await open([wav('1.wav', 3), wav('2.wav', 3)]); player.currentTime = 1.5; player.pause(); await open([wav('9.wav', 3)]);
      const shown = !$('undo').hidden; $('undoBtn').click(); await until(() => !loading);
      return shown && playlist.length === 2 && playlist[0].name === '1.wav' && player.paused && Math.abs(player.currentTime - 1.5) < 0.3 || [shown, state()];
    },
    'Bỏ một bài khỏi danh sách': async () => { await open([wav('1.wav', 3), wav('2.wav', 3), wav('3.wav', 3)]); removeAt(1); const a = playlist.map(x => x.name).join(); removeAt(0); return a === '1.wav,3.wav' && playlist.length === 1 && player.paused || [a, state()]; },
    'Thiếu API toàn màn hình không văng lỗi': () => {
      if (host) return true;                           // app macOS không dùng API này
      const el = document.documentElement; el.requestFullscreen = el.webkitRequestFullscreen = undefined;
      try { toggleFull(); return true; } finally { delete el.requestFullscreen; delete el.webkitRequestFullscreen; }
    },
    'WMA hỏng/độc hại báo lỗi, không treo': async () => {
      const good = new Uint8Array(await fixture('wma-doi-duoi.mp3').arrayBuffer()), bad = [];
      for (let k = 0; k < 60; k++) {
        const b = good.slice(); for (let j = 0; j < 6; j++) b[30 + (k * 7919 + j * 104729) % (k % 2 ? 900 : b.length - 30)] = (k * 31 + j * 17) & 255;
        const t = performance.now(); let x;
        try { x = await decodeWma(b.buffer); } catch (e) { if (!/^(không|file|loại)/.test(e.message)) bad.push(e.message); }
        if (performance.now() - t > 1500) bad.push('chậm ' + k); if (x && x.chans[0].length / x.sr > 60) bad.push('dài ' + k);
      }
      return !bad.length || bad.slice(0, 4);
    },
  };
  Object.assign(T, {
    'Bài đầu hỏng: sang bài sau nhưng vẫn chờ bấm ▶': async () => { setMode('all'); setPlaylist([new File(['x'], '1.mp3'), wav('2.wav', 3)]); await until(() => current === 1 && !loading); await sleep(400); return current === 1 && player.mode === 'engine' && player.paused || state(); },
    'Bấm Dừng thì không tự sang bài sau nữa': async () => { setMode('all'); await open([wav('1.wav', 3), new File(['x'], '2.mp3'), wav('3.wav', 3)]); await playIndex(1, { auto: true }); stopAll(); await sleep(2400); return current === 1 || state(); },
    'Tua đúng lúc hết bài không bị kẹt': async () => {
      await open([wav('1.wav', 3)]); await until(() => player.currentTime > 0.1);
      for (let i = 0; i < 5; i++) {
        player.currentTime = 2.999; const t = performance.now(); while (performance.now() - t < 20); player.currentTime = 1;
        if (!player.paused && !await until(() => player.currentTime > 1.1, 1500)) return [i, state()];
      }
      return true;
    },
    'Âm thanh 5.1 vẫn nghe được kênh giữa': async () => {
      await engine.ensure(); const ab = engine.ctx.createBuffer(6, SR, engine.ctx.sampleRate); ab.getChannelData(2).set(sine(SR, 440));
      engine.attach(ab); player.mode = 'engine'; player.play(); return await loud() || peak();
    },
    'Tốc độ chậm thật sự chạy chậm': async () => {
      await open([wav('1.wav', 6)]); setRate(0.5); await until(() => player.currentTime > 0.2);
      const a = player.currentTime, t = performance.now(); await sleep(1500); const v = (player.currentTime - a) / (performance.now() - t) * 1000; return Math.abs(v - 0.5) < 0.08 || v;
    },
    'Giữ cao độ bật thì đúng nốt, tắt thì trầm xuống': async () => {
      const hz = () => { const an = engine.tap, x = new Float32Array(16384); an.getFloatTimeDomainData(x); let n = 0; for (let i = 1; i < x.length; i++) n += x[i - 1] < 0 && x[i] >= 0; return n / x.length * engine.ctx.sampleRate; };
      await open([wav('1.wav', 8, 440)]); engine.tap = engine.ctx.createAnalyser(); engine.tap.fftSize = 16384; engine.analyser.connect(engine.tap);
      setRate(0.5); setPitch(true); const on = await until(() => Math.abs(hz() - 440) < 12) || hz(); setPitch(false); const off = await until(() => Math.abs(hz() - 220) < 12) || hz(); setPitch(true);
      return on === true && off === true || [on, off];
    },
    'Âm lượng và tắt tiếng có tác dụng thật': async () => {
      await open([wav('1.wav', 6)]); const an = engine.ctx.createAnalyser(), x = new Float32Array(2048); engine.gain.connect(an);
      const lv = () => { an.getFloatTimeDomainData(x); return max(x); }, near = v => until(() => Math.abs(lv() - v) < 0.02);
      setVolume(1); const a = await near(0.275); setVolume(0.5); const b = await near(0.137); toggleMute(); const c = await until(() => lv() === 0); toggleMute(); const d = await near(0.137); setVolume(1);
      return a && b && c && d || [a, b, c, d, lv()];
    },
    'Bật tiếng khi âm lượng đang là 0 thì phải nghe được': async () => { await open([wav('1.wav', 3)]); setVolume(0); toggleMute(); const v = engine.gain.gain.value; setVolume(1); return v > 0.2 || v; },
    'Tốc độ áp dụng cho cả video': async () => { await open([fixture('video.mp4')]); setRate(0.8); return video.playbackRate === 0.8 || video.playbackRate; },
    'Trình duyệt chặn tiếng thì có hướng dẫn': async () => {
      const old = Object.getOwnPropertyDescriptor(engine, 'blocked'); Object.defineProperty(engine, 'blocked', { configurable: true, get: () => true });
      try { setPlaylist([wav('1.wav', 3)]); return await until(() => /chặn tiếng/.test($('osd').textContent)) || state(); } finally { Object.defineProperty(engine, 'blocked', old); }
    },
    'Bộ phát dự phòng (không có AudioWorklet)': async () => {
      await engine.ensure(); const old = engine.worklet; engine.worklet = false; setMode('all');
      try { await open([wav('1.wav', 1), wav('2.wav', 3)]); return await loud() && await until(() => current === 1 && player.currentTime > 0.1) || state(); } finally { engine.worklet = old; }
    },
    'Video hỏng giữa chừng thì báo lỗi': async () => { await open([fixture('video.mp4')]); video.dispatchEvent(new Event('error')); return await until(() => /Không phát được/.test($('trackName').textContent), 1000) || state(); },
    'Bài kẹt khi mở: báo lỗi và không chặn bài khác': async () => {
      await engine.ensure(); engine.timeout = 700; engine.ctx.decodeAudioData = () => new Promise(() => {});
      setPlaylist([wav('1.wav', 3), wav('2.wav', 3)]); const busy = /MỞ/.test($('bigState').textContent), said = await until(() => /quá lâu/.test($('trackName').textContent), 2500);
      delete engine.ctx.decodeAudioData; engine.timeout = 45000; playIndex(1);
      return busy && said && await until(() => player.mode === 'engine' && player.currentTime > 0.1, 3000) || [busy, said, state()];
    },
    'File treo ngay lúc đọc: báo lỗi, nhạc lẫn video': async () => {
      const stuck = name => { const f = wav(name, 1), hang = () => new Promise(() => {}); f.arrayBuffer = hang; f.slice = () => ({ arrayBuffer: hang }); return f; }, out = [];
      await engine.ensure(); engine.timeout = 600;
      try { for (const name of ['a.mp3', 'b.mp4']) { setPlaylist([stuck(name)]); out.push(await until(() => !loading && /quá lâu/.test($('trackName').textContent), 8000)); } } finally { engine.timeout = 45000; }
      await open([wav('ok.wav', 3)]); return out.every(Boolean) && await loud() || [out, state()];
    },
    'WMA bị cắt cụt hoặc thiếu thời lượng: phát hết và cảnh báo': async () => {
      const b = new Uint8Array(await fixture('wma-doi-duoi.mp3').arrayBuffer()), at = b.findIndex((x, i) => x === 0xa1 && b[i + 1] === 0xdc && b[i + 2] === 0xab);
      await open([new File([b.slice(0, b.length >> 1)], 'cut.wma')]); const cut = /thiếu/.test($('osd').textContent);
      const z = b.slice(); z.fill(0, at + 64, at + 72); const w = await decodeWma(z.buffer); return cut && w.chans[0].length / w.sr > 4.9 || [cut, w.chans[0].length / w.sr];
    },
    'WMA Pro báo đúng lý do': async () => {
      const b = new Uint8Array(await fixture('wma-doi-duoi.mp3').arrayBuffer()), at = b.findIndex((x, i) => x === 0x91 && b[i + 1] === 0x07 && b[i + 2] === 0xdc);
      b[at + 78] = 0x62; await open([new File([b], 'pro.wma')]); return /Pro/.test($('trackName').textContent) || $('trackName').textContent;
    },
    'Cảnh báo của bài cũ không dính sang bài mới': async () => { engine.warn = 'CŨ'; await open([wav('1.wav', 2)]); return !/CŨ/.test($('osd').textContent) || $('osd').textContent; },
    'Mở bằng trình duyệt thì không nhắc gì về cập nhật': () => $('update').hidden && $('verRow').hidden === !host || [$('update').hidden, $('verRow').hidden, !!host],
    'Có bản mới: báo đúng phiên bản, bấm Để sau thì ẩn': () => withShell(sent => {
      updateInfo({ state: 'available', current: '2.1.0', version: '2.1.1' });
      const shown = !$('update').hidden && /2\.1\.1/.test($('updateText').textContent) && /2\.1\.0/.test($('verText').textContent);
      $('updateLater').click(); const hid = $('update').hidden;
      updateInfo({ state: 'available', version: '2.1.1' }); $('updateGo').click();
      return shown && hid && sent.join() === 'update' || [shown, hid, sent, $('updateText').textContent];
    }),
    'Bản cần cài lại app thì nút là Tải bản mới': () => withShell(sent => { updateInfo({ state: 'shell', version: '3.0.0' }); return $('updateGo').textContent === 'Tải bản mới' && !$('update').hidden || $('updateGo').textContent; }),
    'Tải xong khi đang mở bài: nhạc vẫn chạy, không tự nạp lại': () => withShell(async sent => {
      await open([wav('1.wav', 6)]); await until(() => player.currentTime > 0.2); const t = player.currentTime;
      updateInfo({ state: 'loading', version: '2.1.1' }); const busy = $('updateGo').hidden && $('updateLater').hidden;
      updateInfo({ state: 'done', version: '2.1.1' }); const none = !sent.length; await sleep(400);
      const going = !player.paused && player.currentTime > t + 0.2; $('updateGo').click();
      return busy && none && going && sent.join() === 'useNow' || [busy, none, going, sent, state()];
    }),
    'Tải xong đúng lúc đang chọn file: không tự nạp lại': () => withShell(sent => {
      playlist = []; $('fileInput').click = () => {};      // hộp chọn file còn mở, chưa có bài nào
      try { pick(false, false); updateInfo({ state: 'done', version: '2.1.1' }); } finally { delete $('fileInput').click; }
      return !sent.includes('useNow') && !$('update').hidden && $('updateGo').textContent === 'Dùng ngay' || JSON.stringify([sent, $('updateText').textContent]);
    }),
    'Tải xong khi chưa mở bài: dùng bản mới luôn': () => withShell(async sent => {
      touched = false;
      const old = playlist; unload(); playlist = [];
      try { updateInfo({ state: 'done', version: '2.1.1' }); return sent.join() === 'useNow' || sent; } finally { playlist = old; }
    }),
    'Tải lỗi thì cho thử lại': () => withShell(sent => { updateInfo({ state: 'error', version: '2.1.1', reason: 'Ổ đĩa đầy.' }); $('updateGo').click(); return /Ổ đĩa đầy/.test($('updateText').textContent) && /Thử lại/.test($('updateGo').textContent) && sent.join() === 'update' || [$('updateGo').textContent, sent]; }),
    'Kiểm tra cập nhật bằng tay: có trả lời': () => withShell(sent => {
      $('verCheck').click(); updateInfo({ state: 'checking' }); const busy = /Đang kiểm tra/.test($('osd').textContent); updateInfo({ state: 'none', current: '2.1.0' }); const newest = /mới nhất/.test($('osd').textContent) && $('update').hidden;
      updateInfo({ state: 'failed', reason: 'Hãy xem lại kết nối mạng.' }); return busy && newest && /mạng/.test($('osd').textContent) && sent.join() === 'checkUpdate' || [newest, $('osd').textContent, sent];
    }),
    'File đa phương tiện chưa hỗ trợ được nêu rõ, không lặng lẽ bỏ qua': async () => { await open([wav('1.wav', 2), new File(['x'], 'b.amr'), new File(['x'], 'c.wmv')], false); await playIndex(2); return playlist.length === 3 && /chưa hỗ trợ/.test(playlist[2].err) || [playlist.length, state()]; },
  });
  // Giả làm vỏ app macOS: ghi lại những gì trang gửi ra
  const withShell = async run => {
    const old = tell, sent = []; tell = m => { sent.push(m); };
    try { return await run(sent); } finally { tell = old; updateInfo({ state: 'idle' }); if (!host) $('verRow').hidden = true; }
  };
  const playIndexWith = files => { setPlaylist(files); return until(() => !loading); };
  const res = [];
  for (const [name, fn] of Object.entries(T)) {
    if (only && !new RegExp(only).test(name)) continue;
    let info;
    try { info = await Promise.race([fn(), sleep(20000).then(() => 'quá 20 giây')]); } catch (e) { info = 'lỗi: ' + e.message; }
    res.push({ name, ok: info === true, info: info === true ? '' : JSON.stringify(info) });
    try { stopAll(); setMode('stop'); setRate(1, false); clearAB(true); } catch { /* bản cũ chưa có hàm này */ }
  }
  return res;
};
