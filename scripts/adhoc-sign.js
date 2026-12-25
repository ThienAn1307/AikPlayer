// Chạy sau khi electron-builder đóng gói xong. Máy Mac chip Apple từ chối mọi app không có chữ ký,
// nên khi không có chứng chỉ Apple Developer vẫn phải ký ad-hoc (codesign -s -).
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'darwin') return;
  if (ctx.appOutDir.endsWith('-temp')) return;      // hai nửa x64/arm64 chưa ghép: ký sớm sẽ làm hỏng bước ghép
  const app = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
