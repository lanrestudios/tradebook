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
    gate.style.cssText = 'position:fixed;inset:0;z-index:999;background:#0b0d17;color:#eef0fa;display:flex;align-items:center;justify-content:center;padding:24px';
    gate.innerHTML = `<form style="width:100%;max-width:320px;display:grid;gap:12px">
      <img src="logo.png" alt="TradBook" style="width:100%;height:auto;margin-bottom:12px">
      <input name="u" placeholder="Username" autocomplete="username" autocapitalize="none" required>
      <input name="p" type="password" placeholder="Password" autocomplete="current-password" required>
      <button class="main">Log in</button>
      <p role="alert" style="text-align:center;margin:0;color:#fb6f84"></p></form>`;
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
    sheet.textContent = '@keyframes tbspin{to{transform:rotate(360deg)}}#gate .tbspin{display:inline-block;width:14px;height:14px;margin-right:8px;vertical-align:-2px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:tbspin .7s linear infinite}#gate button:disabled{opacity:.8;cursor:wait}';
    document.head.append(sheet);
    const setBusy = on => {
      button.disabled = on;
      button.setAttribute('aria-busy', on);
      button.innerHTML = on ? '<span class="tbspin" aria-hidden="true"></span>Logging in...' : 'Log in';
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (button.disabled) return;          // ignore extra clicks while logging in
      msg.textContent = '';
      setBusy(true);
      const name = form.u.value.trim().toLowerCase();
      try { await auth.signInWithEmailAndPassword(name.includes('@') ? name : name + DOMAIN, form.p.value); }
      catch (e) { setBusy(false); msg.textContent = e.code === 'auth/network-request-failed' ? 'No internet connection.' : 'Wrong username or password.'; }
    };
    // No saved sessions: every launch or reload starts at the login page.
    const button = form.querySelector('button');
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

    function onUser(user) {
      if (!user) { if (uid) location.replace(location.pathname); return; }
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
