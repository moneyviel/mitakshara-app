'use strict';
/* Mac: give the finished app one complete, valid signature ("ad-hoc", free, no Apple account).
   Without it, the app's original signature is broken by our security settings and new name, and Macs with
   Apple chips (M1–M4) refuse it as "damaged". Runs on the build server after packaging, before the .dmg is made. */
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  const app = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
  console.log('  • Mac app signed (ad-hoc) and verified: ' + app);
};
