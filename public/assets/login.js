import { icon } from './icons.js';

for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);

const form = document.getElementById('login-form');
const error = document.getElementById('error');
const submit = document.getElementById('submit');
const demo = new URLSearchParams(location.search).has('demo');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  error.textContent = '';
  submit.disabled = true;
  try {
    if (demo) { location.href = './?demo'; return; }
    const res = await fetch('api/v2/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      body: new URLSearchParams({ username: form.username.value, password: form.password.value }),
    });
    const text = (await res.text()).trim();
    // qBittorrent versions differ in what a successful login returns ("Ok.", an empty
    // 200/204, ...), so ask the API whether this session is now signed in.
    const signedIn = res.ok && !/fail/i.test(text) &&
      (await fetch('api/v2/app/version', { credentials: 'same-origin', cache: 'no-store' })).ok;
    if (signedIn) {
      location.href = './';
    } else if (res.status === 403) {
      error.textContent = 'Too many failed attempts. qBittorrent has blocked this address for a while.';
    } else {
      error.textContent = 'That username and password didn’t match.';
      form.password.select();
    }
  } catch {
    error.textContent = 'Can’t reach qBittorrent. Is it running?';
  } finally {
    submit.disabled = false;
  }
});
