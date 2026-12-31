export async function fetchAuthSession() {
  const res = await fetch('/api/auth/session', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to verify session with server.');
  }
  return data;
}

export async function loginWithServer({ email, password }) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok || !data.authenticated) {
    throw new Error(data.error || 'Invalid email or password.');
  }
  return data;
}

export async function logoutFromServer() {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
}

export async function requestPasswordReset(email) {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to send password reset email.');
  }
  return data;
}

export async function validateResetToken({ accessToken = '', tokenHash = '' }) {
  const res = await fetch('/api/auth/reset-password/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken, tokenHash }),
  });
  const data = await res.json();
  if (!res.ok || !data.valid) {
    return { valid: false, error: data.error || 'Reset link is invalid or has expired.' };
  }
  return data;
}

export async function submitPasswordReset({ accessToken = '', tokenHash = '', newPassword }) {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken, tokenHash, newPassword }),
  });
  const data = await res.json();
  if (!res.ok || !data.reset) {
    throw new Error(data.error || 'Password reset failed.');
  }
  return data;
}
