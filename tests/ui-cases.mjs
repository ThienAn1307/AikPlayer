// Test thao tác thật (chuột, phím, kéo thả) và bố cục. Trả về true là đạt, khác true là thông tin lỗi.
import { copyFileSync, rmSync } from 'node:fs';

const st = `({ mode: player.mode, t: +player.currentTime.toFixed(2), cur: current, n: playlist.length, paused: player.paused })`;
const SIZES = [[1440, 900], [1100, 652], [800, 600], [480, 320]];
// Phần tử nằm trọn trong cửa sổ và không bị thứ khác che
const reachable = list => `${JSON.stringify(list)}.filter(s => {
  const e = document.querySelector(s); if (!e) return true;
  const r = e.getBoundingClientRect(); if (!r.width || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return true;
  const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(h && (e.contains(h) || h.contains(e)));
})`;
const MAIN = ['#btnPlay', '#btnStop', '#btnPrev', '#btnNext', '#btnBack5', '#btnFwd5', '#abSetA', '#abSetB', '#abUndo', '#spSlow', '#rateChip',
  '#spFast', '#btnList', '#btnCtl', '#btnFull', '#btnMute', '#seekwrap', '#tbFolder', '#tbFile', '#btnMode'];

export const cases = {
  'Mọi nút chính bấm được ở 4 cỡ cửa sổ': async (c, h) => {
    const bad = [];
    for (const [w, hgt] of SIZES) { await c.size(w, hgt); await c.load(); await c.play([h.mp3]); const r = await c.ev(reachable(MAIN)); if (r.length) bad.push([w, ...r]); }
    return !bad.length || bad;
  },
  'Thanh báo bản mới không che nút nào ở 4 cỡ cửa sổ': async (c, h) => {
    const bad = [];
    for (const [w, hgt] of SIZES) {
      await c.size(w, hgt); await c.load(); await c.play([h.mp3]);
      await c.ev(`updateInfo({ state: 'done', current: '2.1.0', version: '2.10.10' })`);
      const r = await c.ev(reachable([...MAIN, '#updateGo', '#updateLater', '#btCur'])); if (r.length || await c.ev(`$('update').hidden`)) bad.push([w, ...r]);
    }
    return !bad.length || bad;
  },
  'Bảng Cài đặt và Playlist không che nút, không lọt ra ngoài': async c => {
    const bad = [];
    for (const [w, hgt] of SIZES) {
      await c.size(w, hgt); await c.load();
      if (!await c.ev(`$('plpanel').classList.contains('open')`)) await c.click('#btnList');
      const list = await c.ev(reachable([...MAIN.filter(s => s !== '#btnMode'), '#plAdd'])); if (list.length) bad.push([w, 'list', ...list]);
      await c.click('#btnCtl');
      const set = await c.ev(reachable(['#btnPlay', '#btnCtl', '#btnNext', '#cpanel [data-close]'])); if (set.length) bad.push([w, 'set', ...set]);
    }
    return !bad.length || bad;
  },
  'Tên bài dài đọc được trong Playlist': async (c, h) => {
    await c.size(1100, 652); await c.files([h.folder], '#dirInput'); await c.until('playlist.length === 2');
    return h.same(await c.ev(`[...document.querySelectorAll('.pl-item')].map(r => { const n = r.querySelector('.name'); return [n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1, r.title.includes('nghe và điền từ'), /6\\.(123|45)/.test(r.innerText)]; })`), [[true, true, true], [true, true, true]]);
  },
  'Kéo thả một file khi mở bằng file://': async (c, h) => { await c.drop([h.mp3], '#display'); return await c.until('playlist.length === 1 && player.mode === "engine"') || c.ev(st); },
  'Kéo thả thư mục: phát được hoặc có hướng dẫn': async (c, h) => {
    await c.drop([h.folder], '#display');
    return await c.until(`playlist.length === 2 || /Mở thư mục/.test($('osd').textContent)`, 3000) || c.ev(st);
  },
  'Thả vào Playlist thì nối thêm': async (c, h) => { await c.play([h.mp3]); await c.drop([h.wma], '#plpanel'); return await c.until('playlist.length === 2 && current === 0') || c.ev(st); },
  'Nút Thêm nối vào danh sách': async (c, h) => { await c.play([h.mp3]); await c.ev(`$('fileInput').click = () => {}`); await c.click('#plAdd'); await c.files([h.wma]); return await c.until('playlist.length === 2 && current === 0 && !player.paused') || c.ev(st); },
  'Nút lùi 5 giây và chậm lại nằm sẵn trên thanh điều khiển': async (c, h) => {
    await c.play([h.mp3]); await c.ev('player.currentTime = 4; 0'); await c.click('#btnBack5'); await c.click('#spSlow'); await c.click('#spSlow'); await c.click('#spSlow');
    const r = await c.ev('[player.currentTime < 1.5, rate, player.paused]'); return h.same(r, [true, 0.7, false]);
  },
  'Đặt A rồi B bằng chuột thì lặp, Hủy lặp thì thôi': async (c, h) => {
    await c.play([h.mp3]); await c.click('#abSetA'); await h.sleep(700); await c.click('#abSetB'); await h.sleep(1500);
    const a = await c.ev('player.currentTime <= pointB + 0.1 && !player.paused'); await c.click('#abUndo'); return h.same([a, await c.ev('pointA')], [true, null]);
  },
  'Đoạn lặp quá ngắn bị từ chối': async (c, h) => { await c.play([h.mp3]); await c.ev('player.pause(); setA(); player.currentTime = pointA + 0.05; setB()'); return h.same(await c.ev('pointB'), null); },
  'Space sau khi bấm chuột luôn là phát/dừng': async (c, h) => { await c.play([h.mp3]); await c.click('#btnList'); await c.key(' ', 'Space'); await h.sleep(150); return h.same(await c.ev(`[player.paused, $('plpanel').classList.contains('open')]`), [true, false]); },
  'Bàn phím: Tab tới nút rồi Space là bấm nút đó': async (c, h) => {
    await c.play([h.mp3]);
    for (let i = 0; i < 40 && await c.ev('document.activeElement.id') !== 'spSlow'; i++) await c.key('Tab', 'Tab');
    await c.key(' ', 'Space'); return h.same(await c.ev('[rate, player.paused]'), [0.9, false]);
  },
  'Bàn phím: chọn, phát và xóa bài trong Playlist': async (c, h) => {
    await c.files([h.mp3, h.wma]); await c.until('playlist.length === 2 && !loading');
    await c.ev(`document.querySelector('.pl-item').focus()`); await c.key('ArrowDown', 'ArrowDown'); await c.key('Enter', 'Enter');
    const a = await c.until('current === 1 && !player.paused'); await c.key('Delete', 'Delete'); return h.same([a, await c.ev('playlist.length')], [true, 1]);
  },
  'Phím mũi tên trên thanh âm lượng chỉnh âm lượng, không tua': async (c, h) => { await c.play([h.mp3]); await c.ev(`player.pause(); $('vol').focus()`); const t = await c.ev('player.currentTime'); await c.key('ArrowLeft', 'ArrowLeft'); return h.same(await c.ev(`[volume < 1, Math.abs(player.currentTime - ${t}) < 0.05]`), [true, true]); },
  'Esc đóng bảng Cài đặt': async c => { await c.click('#btnCtl'); await c.key('Escape', 'Escape'); return await c.ev(`!$('cpanel').classList.contains('open')`); },
  'Cmd+C, Cmd+L không kích hoạt phím tắt': async (c, h) => { await c.key('c', 'KeyC', 4); await c.key('l', 'KeyL', 4); return h.same(await c.ev(`[rate, $('plpanel').classList.contains('open')]`), [1, true]); },
  'Telex: phím [ gõ ra ơ vẫn đặt điểm A': async (c, h) => { await c.play([h.mp3]); await c.key('ơ', 'BracketLeft'); return await c.ev('pointA !== null'); },
  'Phím tắt chữ cái không lọt ra ngoài (tránh tiếng bíp trên macOS)': async c => c.ev(`['l', 'p', 'c', 'z', 'm'].every(k => !window.dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true })))`),
  'Bấm nhanh nút xóa trong Playlist không làm phát bài': async (c, h) => {
    await c.files([h.mp3]); await c.until('playlist.length === 1 && !loading');
    await c.ev(`setPlaylist([1, 2, 3, 4, 5, 6].map(i => new File([playlist[0].file], i + '.mp3')))`); await c.until('playlist.length === 6 && !loading');
    await c.click('.pl-item:nth-child(3) .del', 2); await h.sleep(500); return h.same(await c.ev('[playlist.length, player.paused, current]'), [4, true, 0]);
  },
  'Video đã bị xóa báo đúng lý do': async (c, h) => {
    const f = h.tmp + '/xoa.mp4'; copyFileSync(h.video, f); await c.files([h.mp3, f]); await c.until('playlist.length === 2 && !loading'); rmSync(f);
    await c.ev('playIndex(playlist.findIndex(x => x.name === "xoa.mp4"))'); return await c.until(`/không đọc được/.test($('trackName').textContent)`, 3000) || c.ev(`$('trackName').textContent`);
  },
  'Kéo thanh tua': async (c, h) => {
    await c.play([h.mp3]); await c.ev('player.pause()'); const [, y, x, w] = await c.at('#seekwrap');
    await c.mouse('mousePressed', x + w * 0.1, y); await c.mouse('mouseMoved', x + w * 0.4, y); await c.mouse('mouseMoved', x + w * 0.6, y); await c.mouse('mouseReleased', x + w * 0.6, y);
    const p = await c.ev('player.currentTime / player.duration'); return Math.abs(p - 0.6) < 0.08 || p;
  },
  'Nút và thanh trượt đều có tên cho trình đọc màn hình': async c => {
    const r = await c.ev(`[...document.querySelectorAll('button, input[type=range], [role=slider]')].filter(e => !/[\\p{L}]{2}/u.test(e.getAttribute('aria-label') || e.textContent)).map(e => e.id || e.className)`); return !r.length || r;
  },
  'Chữ đủ tương phản (4.5:1)': async (c, h) => {
    await c.play([h.mp3]); await c.click('#btnCtl');
    const r = await c.ev(`(() => { const lum = v => { const [r, g, b] = v.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const rgb = s => (s.match(/[\\d.]+/g) || []).map(Number), bg = e => { for (; e; e = e.parentElement) { const v = rgb(getComputedStyle(e).backgroundColor); if (v.length === 3 || v[3] > 0.9) return v.slice(0, 3); } return [0, 0, 0]; };
      const out = []; for (const e of document.querySelectorAll('body *')) { if (e.disabled || !e.offsetParent || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
        const a = lum(rgb(getComputedStyle(e).color).slice(0, 3)), b = lum(bg(e)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < 4.5) out.push([e.id || e.className, +k.toFixed(2)]); } return out; })()`);
    return !r.length || r;
  },
  'Nút đủ to để bấm (28px)': async c => { const r = await c.ev(`[...document.querySelectorAll('button')].filter(e => e.offsetParent && (e.offsetWidth < 28 || e.offsetHeight < 28)).map(e => [e.id || e.className, e.offsetWidth, e.offsetHeight])`); return !r.length || r; },
};
