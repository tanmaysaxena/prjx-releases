// The feedback form on a product's page. It posts to the sheet named in the dialog's data-url; nothing else.
const dialog = document.getElementById('feedback');
if (dialog) {
  const form = dialog.querySelector('form');
  const { email, message } = form.elements;
  const send = form.querySelector('[type=submit]');
  const problem = form.querySelector('[role=alert]');
  const done = form.querySelector('[role=status]');
  // The same rule as the sheet's script and the apps: the format only.
  const good = (v) => v.length <= 254 && !v.includes('..') && /^[^\s@.](?:[^\s@]*[^\s@.])?@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(v);
  const kind = () => form.elements.type.value;
  let left = false;
  const check = () => {
    const ok = good(email.value.trim());
    email.setAttribute('aria-invalid', String(left && !ok));
    problem.textContent = left && !ok ? 'Enter an email address like name@example.com.' : '';
    send.disabled = !(kind() && message.value.trim() && ok);
  };
  form.addEventListener('input', check);
  email.addEventListener('blur', () => { left = true; check(); });
  document.querySelectorAll('[data-feedback]').forEach((b) => b.addEventListener('click', () => { done.textContent = ''; dialog.showModal(); check(); }));
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());

  const id = () => {
    try {
      let v = localStorage.getItem('feedback.id');
      if (!v) localStorage.setItem('feedback.id', (v = crypto.randomUUID()));
      return v;
    } catch { return crypto.randomUUID(); }
  };
  const system = () => {
    const ua = navigator.userAgent;
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
    const browser = ua.match(/(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/);
    return { os, osVersion: browser ? `${{ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[browser[1]] ?? browser[1]} ${browser[2]}` : '', arch: '', language: navigator.language, screen: `${screen.width}x${screen.height}, window ${innerWidth}x${innerHeight}` };
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    send.disabled = true;
    send.textContent = 'Sending…';
    try {
      const reply = await fetch(dialog.dataset.url, {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ product: dialog.dataset.product, version: dialog.dataset.version, build: 'web', type: kind(), message: message.value.trim(), email: email.value.trim(), website: form.elements.website.value, installId: id(), where: location.pathname, system: system() }),
      }).then((r) => r.json());
      if (!reply.ok) throw new Error(reply.error);
      message.value = '';
      done.textContent = 'Thank you. It has arrived, and we will reply to you if we need to.';
    } catch (error) {
      // Nothing is kept here: the words stay in the form to be sent again.
      done.textContent = `It did not go through${error.message && !/fetch|JSON/i.test(error.message) ? `: ${error.message}` : ''}. Please try again in a little while.`;
    }
    send.textContent = 'Send';
    check();
  });
}
