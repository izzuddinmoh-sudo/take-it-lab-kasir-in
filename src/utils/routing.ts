import type { RoleTab } from '../types/warkop';

export type AppRoute = RoleTab;

const STAFF_SEGMENT_RE = /\/(kasir|owner|staf|staff)\/?$/i;

/**
 * Mengembalikan base path aplikasi tanpa segmen rute staf (/kasir atau /owner).
 * Kosong jika aplikasi berjalan langsung di root domain.
 */
export function getAppBasePath(): string {
  if (typeof window === 'undefined') return '';
  const stripped = window.location.pathname
    .replace(STAFF_SEGMENT_RE, '')
    .replace(/\/+$/, '');
  return stripped === '/' ? '' : stripped;
}

/** URL dasar halaman pelanggan (tanpa /kasir, /owner, atau query string). */
export function getCustomerBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${getAppBasePath()}`;
}

/** Membaca rute aktif dari pathname URL (dan parameter query lama bila ada). */
export function parseCurrentRoute(): {
  route: AppRoute;
  needsCanonicalReplace: boolean;
} {
  if (typeof window === 'undefined') {
    return { route: 'customer', needsCanonicalReplace: false };
  }

  const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (pathname.endsWith('/owner')) {
    return { route: 'owner', needsCanonicalReplace: false };
  }
  if (pathname.endsWith('/kasir')) {
    return { route: 'kasir', needsCanonicalReplace: false };
  }
  if (pathname.endsWith('/staf') || pathname.endsWith('/staff')) {
    return { route: 'kasir', needsCanonicalReplace: true };
  }

  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode')?.toLowerCase();
  if (mode === 'kasir') {
    return { route: 'kasir', needsCanonicalReplace: true };
  }
  if (mode === 'owner') {
    return { route: 'owner', needsCanonicalReplace: true };
  }

  return { route: 'customer', needsCanonicalReplace: false };
}

/** Membaca nomor meja dari parameter query ?meja=... bila valid. */
export function parseTableFromUrl(maxTables: number): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('meja')?.replace(/\D/g, '');
  if (!raw) return undefined;
  const num = Math.min(Math.max(1, Number(raw)), Math.max(1, maxTables));
  return String(num).padStart(2, '0');
}

export function buildRoutePath(route: AppRoute): string {
  const base = getAppBasePath();
  if (route === 'customer') {
    return base ? `${base}/` : '/';
  }
  return `${base}/${route}`;
}

export function pushRoute(route: AppRoute, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  const target = buildRoutePath(route);
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === target) return;
  if (options?.replace) {
    window.history.replaceState({}, '', target);
  } else {
    window.history.pushState({}, '', target);
  }
}
