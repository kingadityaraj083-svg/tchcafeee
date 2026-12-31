export function normalizePath(pathname = '/') {
  const clean =
    String(pathname || '/')
      .split('?')[0]
      .split('#')[0]
      .replace(/\/+$/, '') || '/';
  return clean.toLowerCase();
}

export function resolveRoute(pathname, ownerLoggedIn) {
  const path = normalizePath(pathname);

  if (path === '/track') {
    return { view: 'tracker', path: '/track', redirected: false };
  }

  if (path === '/owner/dashboard') {
    if (!ownerLoggedIn) {
      return { view: 'owner-login', path: '/owner', redirected: true };
    }
    return { view: 'owner-dashboard', path: '/owner/dashboard', redirected: false };
  }

  if (path === '/owner/forgot-password') {
    if (ownerLoggedIn) {
      return { view: 'owner-dashboard', path: '/owner/dashboard', redirected: true };
    }
    return { view: 'owner-forgot', path: '/owner/forgot-password', redirected: false };
  }

  if (path === '/owner/reset-password') {
    return { view: 'owner-reset', path: '/owner/reset-password', redirected: false };
  }

  if (path === '/owner' || path === '/admin-login') {
    if (ownerLoggedIn) {
      return { view: 'owner-dashboard', path: '/owner/dashboard', redirected: true };
    }
    return { view: 'owner-login', path: '/owner', redirected: false };
  }

  return {
    view: 'menu',
    path: '/',
    redirected: path !== '/' && path !== '/menu',
  };
}
