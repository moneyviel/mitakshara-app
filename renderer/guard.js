'use strict';
/* Compulsory updates: when our server says this version is too old, Mitakshara shows only the
   "Update now" screen until the new version is installed. Client files stay safe and untouched. */
function mustUpdateView(need) {
  root().innerHTML = `<div class="entry">${BRAND('A required update is ready', 'For your security, this version of Mitakshara must be updated before it can open again.', ['Your clients, cases and documents stay exactly as they are.', 'It takes about a minute. Mitakshara closes, installs and opens again by itself.', 'Please keep the internet on until it finishes.'])}
   <div class="formside"><div class="formbox">
    <h1>Update required</h1><div class="muted">Version ${esc(need)} or newer is needed. This computer has version ${esc(S.status.version)}.</div>
    <button class="btn wide mt20" id="mu_go">Update now</button><div class="err" id="mu_err"></div><div class="small muted mt14" id="mu_msg"></div>
    <div class="small muted mt14">Need help? Write to us. Support replies within 72 hours.</div></div></div></div>`;
  const go = async () => {
    const b = $('#mu_go'); b.disabled = true; $('#mu_err').textContent = ''; const msg = t => { $('#mu_msg').textContent = t; };
    try {
      msg('Checking for the new version…'); const r = await call('updateCheck');
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not reach the update server.');
      if (r.upToDate) throw new Error('The new version is not available yet. Please try again in a little while.');
      msg('Downloading version ' + r.version + '…'); await call('updateDownload');
      msg('Installing… Mitakshara will open again by itself in a few seconds.'); await new Promise(z => setTimeout(z, 1200)); await call('updateInstall');
    } catch (e) { b.disabled = false; $('#mu_err').textContent = e.message; msg(''); }
  };
  $('#mu_go').onclick = go;
}

(() => {
  const prevStart = start;
  start = async function (msg) {
    S.status = await call('status');
    if (S.status.licence && S.status.licence.valid && S.status.licence.updateRequired) return mustUpdateView(S.status.licence.updateRequired);
    return prevStart.apply(this, arguments);
  };
  /* while the sign-in screen is showing, ask quietly (at most every 30 minutes) whether this version is still allowed */
  const prevLogin = loginView; let askedAt = 0;
  loginView = function () {
    const r = prevLogin.apply(this, arguments);
    if (Date.now() - askedAt > 30 * 60000) { askedAt = Date.now(); call('updateCheck').then(u => { if (u && u.required) start(); }).catch(() => {}); }
    return r;
  };
})();
