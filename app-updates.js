(function () {
  'use strict';

  const current = document.querySelector('meta[name="app-version"]')?.content || '';
  const button = document.getElementById('updateApp');
  const status = document.getElementById('appUpdateStatus');
  if (!button || !status) return;
  const notice = document.createElement('div');
  notice.className = 'app-update-notice hidden';
  notice.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = 'An app update is ready. Save unfinished work, then update.';
  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'primary';
  apply.textContent = 'Update the app';
  const later = document.createElement('button');
  later.type = 'button';
  later.className = 'text-button';
  later.textContent = 'Later';
  notice.append(text, apply, later);
  document.body.append(notice);
  let busy = false;
  let dismissed = '';
  let latest = current;
  let lastCheck = 0;

  function announce(version) {
    latest = version;
    const available = version !== current;
    notice.classList.toggle('hidden', !available || dismissed === version);
    button.textContent = available ? 'Update the app · New version' : 'Update the app';
    status.textContent = available ? 'A newer version is ready.' : 'You’re up to date.';
  }

  async function release() {
    const response = await fetch('app-release.json', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!response.ok)
      throw Error('Could not check for updates. Check your connection and try again.');
    const value = await response.json();
    if (typeof value.version !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(value.version))
      throw Error('The update information is unavailable. Please try again.');
    return value.version;
  }

  async function check() {
    if (busy || Date.now() - lastCheck < 30000) return;
    lastCheck = Date.now();
    try {
      announce(await release());
    } catch {
      /* Keep working normally when offline. */
    }
  }

  async function activate(registration) {
    if (!registration) return;
    await registration.update();
    const worker = registration.installing || registration.waiting;
    if (!worker || worker.state === 'activated') return;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => finish(Error('The update is still downloading. Try again shortly.')),
        20000,
      );
      function finish(error) {
        clearTimeout(timer);
        worker.removeEventListener('statechange', changed);
        error ? reject(error) : resolve();
      }
      function changed() {
        if (worker.state === 'activated') finish();
        if (worker.state === 'redundant')
          finish(Error('The update could not install. Please try again.'));
        if (worker.state === 'installed') worker.postMessage({ type: 'SKIP_WAITING' });
      }
      worker.addEventListener('statechange', changed);
      if (worker.state === 'installed') worker.postMessage({ type: 'SKIP_WAITING' });
      changed();
    });
  }

  async function update() {
    if (busy) return;
    const call = document.querySelector(
      '.loop-call-dialog.is-calling, .loop-call-dialog.is-connected',
    );
    if (call) {
      status.textContent = 'Finish your call before updating the app.';
      return;
    }
    busy = true;
    button.disabled = apply.disabled = true;
    status.textContent = 'Checking and downloading the latest app…';
    try {
      const version = await release();
      const registration = await navigator.serviceWorker?.getRegistration();
      await activate(registration);
      status.textContent = 'Opening the latest version…';
      const url = new URL(location.href);
      url.searchParams.set('_app_release', version);
      // A normal navigation preserves account storage and honors unsaved-work warnings.
      location.replace(url.href);
    } catch (error) {
      status.textContent = error.message || 'Could not update. Please try again.';
    } finally {
      busy = false;
      button.disabled = apply.disabled = false;
    }
  }

  button.onclick = apply.onclick = update;
  later.onclick = () => {
    dismissed = latest;
    notice.classList.add('hidden');
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  window.addEventListener('focus', check);
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    lastCheck = 0;
    check();
  });
  setInterval(check, 5 * 60 * 1000);
  announce(current);
  status.textContent = 'Check for updates without reinstalling or signing out.';
  check();
})();
