// Gives Tradebook its login, saving, screenshots and downloads outside Claude.
(() => {
  const DOMAIN = '@tradebook.app';   // username "uthman" signs in as uthman@tradebook.app
  let ready;
  const session = new Promise(r => (ready = r));
  let fs, uid, shots;
  const cache = new Map();

  async function compress(file) {
    const img = await createImageBitmap(file);
    let size = 1600, q = 0.85, out;
    do {
      const k = Math.min(1, size / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q);
      size *= 0.85; q = Math.max(0.6, q - 0.05);
    } while (out.length > 700000);   // a Firestore document holds under 1 MB
    return out;
  }
  const load = id => {
    if (!cache.has(id)) cache.set(id, shots.doc(id).get().then(s => s.data()?.url || '').catch(() => { cache.delete(id); return ''; }));
    return cache.get(id);
  };
  const assets = {
    async upload(file) {
      const url = await compress(file), ref = shots.doc();
      await ref.set({ url }); cache.set(ref.id, Promise.resolve(url));
      return { id: ref.id };
    },
    async delete(id) { await shots.doc(id).delete(); cache.delete(id); }
  };
  const downloads = {
    async save({ filename, data }) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      a.download = filename; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  };
  window.claude = {
    async use(name) {
      await session;
      if (name === 'db') return fs;
      if (name === 'user') return { id: async () => uid };
      return name === 'assets' ? assets : downloads;
    }
  };

  // Show stored screenshots wherever the app points to /_blob/<id>
  function fill(root) {
    root.querySelectorAll('img[src^="/_blob/"]').forEach(img => {
      const id = img.getAttribute('src').slice(7);
      img.removeAttribute('src');
      session.then(() => load(id)).then(url => url && (img.src = url));
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    fill(document);
    new MutationObserver(() => fill(document)).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    document.addEventListener('click', ev => {
      const a = ev.target.closest('a[href^="/_blob/"]');
      if (!a) return;
      ev.preventDefault();
      load(a.getAttribute('href').slice(7)).then(url => {
        const d = document.createElement('dialog');
        d.style.cssText = 'padding:0;border:0;background:none;max-width:96vw;max-height:92vh';
        d.innerHTML = '<img alt="Screenshot" style="max-width:96vw;max-height:90vh;display:block">';
        d.firstChild.src = url;
        d.onclick = () => d.remove();
        document.body.append(d); d.showModal();
      });
    });

    const gate = document.createElement('div');
    gate.id = 'gate';
    gate.style.cssText = 'position:fixed;inset:0;z-index:999;background:#fff;color:#1f2233;display:flex;align-items:center;justify-content:center;overflow:auto';
    gate.innerHTML = `<form style="max-width:400px;margin:auto;padding:24px;display:grid;gap:12px">
      <img src="logo.png" alt="TradBook" style="width:180px;height:auto;margin-bottom:20px"><h1 style="margin:0;font-size:26px">Log in</h1>
      <input name="u" placeholder="Username" aria-label="Username" autocomplete="username" autocapitalize="none" required>
      <div class="pw"><input name="p" type="password" placeholder="Password" autocomplete="current-password" required><button type="button" class="eye" aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24" width="18" height="18" style="width:18px;height:18px;flex:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
      <button class="main">Log in</button>
      <p role="alert" style="text-align:center;margin:0;color:#d23f4a"></p></form><aside><h2>Your trading journal</h2><p>Log trades, review your performance and keep your plan in one place.</p></aside>`;
    document.body.append(gate);
    const form = gate.firstElementChild, msg = form.querySelector('p');
    const cfg = window.FIREBASE_CONFIG || {};
    if (!window.firebase) { msg.textContent = 'Couldn’t load Firebase. Check your internet and reload.'; return; }
    if (!cfg.apiKey || cfg.apiKey === 'PASTE_HERE') { msg.textContent = 'Add your Firebase details to firebase-config.js first.'; return; }
    firebase.initializeApp(cfg);
    const auth = firebase.auth();
    fs = firebase.firestore();
    fs.settings({ ignoreUndefinedProperties: true, merge: true });
    const sheet = document.createElement('style');
    sheet.textContent = [
      '#gate input{min-height:48px;border-radius:11px;font-size:16px}#gate .pw{position:relative}#gate .pw input{width:100%;padding-right:70px}#gate .eye{box-shadow:none;display:flex;align-items:center;position:absolute;right:6px;top:50%;transform:translateY(-50%);min-height:36px;padding:0 12px;border:0;border-radius:9px;background:none;color:var(--mute);font-size:13px;font-weight:600;box-shadow:none}#gate .eye:hover{color:var(--ink);background:#efedfc;transform:translateY(-50%)}',
      '@keyframes tbspin{to{transform:rotate(360deg)}}',
      '@keyframes tbshine{to{transform:translateX(100%)}}',
      '@keyframes tbfade{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}',
      '#gate button.main{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;transition:opacity .2s,transform .15s,filter .2s}',
      '#gate button.main:active:not(:disabled){transform:scale(.98)}',
      '#gate .tbspin{flex:none;width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;border-right-color:rgba(255,255,255,.85);animation:tbspin .75s cubic-bezier(.45,.1,.55,.9) infinite;box-shadow:0 0 10px rgba(255,255,255,.18)}',
      '#gate .tblabel{animation:tbfade .2s ease both}',
      '#gate button.main[aria-busy=true]{cursor:progress}',
      '#gate button.main[aria-busy=true]::after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.22) 50%,transparent 70%);animation:tbshine 1.2s ease-in-out infinite}',
      '#gate button.main,#gate button.main:disabled{color:#fff}',
      '#gate button.main[aria-busy=true]{opacity:1}',
      '#gate button:disabled{cursor:wait}',
      '@media (prefers-reduced-motion:reduce){#gate .tbspin{animation-duration:1.8s}#gate button.main[aria-busy=true]::after{animation:none}}'
    ].join('');
    document.head.append(sheet);
    const setBusy = on => {
      button.disabled = on;
      button.setAttribute('aria-busy', on);
      button.innerHTML = on ? '<span class="tbspin" aria-hidden="true"></span><span class="tblabel">Logging in...</span>' : 'Log in';
    };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let busyAt = 0;                          // when the button went into its loading state
    form.querySelector('.eye').onclick = ev => { const i = form.p, show = i.type === 'password'; i.type = show ? 'text' : 'password'; ev.currentTarget.innerHTML = show ? '<svg viewBox="0 0 24 24" width="18" height="18" style="width:18px;height:18px;flex:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18" style="width:18px;height:18px;flex:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'; ev.currentTarget.setAttribute('aria-pressed', show); ev.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); i.focus(); };
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (button.disabled) return;          // ignore extra clicks while logging in
      msg.textContent = '';
      setBusy(true); busyAt = Date.now();
      const name = form.u.value.trim().toLowerCase();
      try { await auth.signInWithEmailAndPassword(name.includes('@') ? name : name + DOMAIN, form.p.value); }
      catch (e) {
        await sleep(450 - (Date.now() - busyAt));   // keep the loading state visible long enough to notice
        busyAt = 0; setBusy(false);
        msg.textContent = e.code === 'auth/network-request-failed' ? 'No internet connection.' : e.code === 'auth/too-many-requests' ? 'Too many attempts. Wait a few minutes and try again.' : 'Wrong username or password.';
      }
    };
    // No saved sessions: every launch or reload starts at the login page.
    const button = form.querySelector('button.main');
    button.disabled = true;
    auth.setPersistence(firebase.auth.Auth.Persistence.NONE)
      .then(() => auth.signOut())          // also clears a session saved by the old version
      .then(() => { button.disabled = false; auth.onAuthStateChanged(onUser); })
      .catch(() => { msg.textContent = 'Couldn’t start login. Reload and try again.'; });

    // Lock again if the app was left in the background for 15 minutes
    const LOCK_AFTER = 15 * 60 * 1000;
    let hiddenAt = 0;
    const lock = () => {
      document.documentElement.classList.remove('authed');
      gate.style.display = 'flex';
      auth.signOut().finally(() => location.replace(location.pathname));
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (uid && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER) lock();
    });

    async function onUser(user) {
      if (!user) { if (uid) location.replace(location.pathname); return; }
      if (busyAt) { await sleep(700 - (Date.now() - busyAt)); busyAt = 0; }   // show the loading state briefly even on a fast login
      uid = user.uid;
      shots = fs.collection('data/users/' + uid + '/files/shots');
      form.reset(); setBusy(false);
      history.replaceState(null, '', '#dashboard');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      document.documentElement.classList.add('authed');
      gate.style.display = 'none'; ready();
      if (!document.getElementById('logout')) {
        const b = document.createElement('button');
        b.id = 'logout'; b.type = 'button'; b.textContent = 'Log out';
        b.style.cssText = 'display:block;width:100%;margin-top:12px';
        b.onclick = lock;
        document.getElementById('nav').append(b);
      }
    }
  });
})();
