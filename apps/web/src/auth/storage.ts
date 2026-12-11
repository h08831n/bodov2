import {
  databaseNameToSlug,
  isValidCompanySlug,
  isValidDatabaseName,
  slugToDatabaseName,
} from '@bodo/utils';

const ACTIVE_DB_SLUG_KEY = 'bodo_active_db';
const LOGOUT_BROADCAST_KEY = 'bodo_auth_logout_ts';
const LEGACY_STORAGE_KEYS = ['bodo_auth_token', 'bodo_company_databases'] as const;

let inMemoryAccessToken: string | null = null;
let inMemoryAdminToken: string | null = null;
let inMemoryActiveSlug: string | null = null;

/**
 * Normalizes user input (either `demo` or `erp_demo`) to a clean company slug (`demo`).
 */
export function normalizeDbSlug(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim().toLowerCase();
  if (!trimmed) return '';
  if (isValidDatabaseName(trimmed)) {
    return databaseNameToSlug(trimmed);
  }
  if (trimmed.startsWith('erp_')) {
    return trimmed.slice(4);
  }
  return trimmed;
}

/**
 * Converts a company slug or database name into the canonical `erp_<slug>` header value.
 */
export function resolveHeaderDatabaseName(slugOrDb: string | null | undefined): string | null {
  const trimmed = (slugOrDb ?? '').trim().toLowerCase();
  if (!trimmed) return null;
  if (isValidDatabaseName(trimmed)) {
    return trimmed;
  }
  const slug = normalizeDbSlug(trimmed);
  if (isValidCompanySlug(slug)) {
    return slugToDatabaseName(slug);
  }
  return trimmed.startsWith('erp_') ? trimmed : `erp_${trimmed}`;
}

export function purgeLegacyClientStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
    const existingSlug = window.localStorage.getItem(ACTIVE_DB_SLUG_KEY);
    if (existingSlug && existingSlug.startsWith('erp_')) {
      const clean = normalizeDbSlug(existingSlug);
      if (clean) {
        window.localStorage.setItem(ACTIVE_DB_SLUG_KEY, clean);
      } else {
        window.localStorage.removeItem(ACTIVE_DB_SLUG_KEY);
      }
    }
  } catch (err) {
    console.warn('Storage cleanup skipped:', err);
  }
}

export function getSavedDbSlug(): string | null {
  if (inMemoryActiveSlug) {
    return inMemoryActiveSlug;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_DB_SLUG_KEY);
    if (!raw) return null;
    const normalized = normalizeDbSlug(raw);
    return normalized || null;
  } catch (err) {
    console.warn('Failed reading database slug from storage:', err);
    return null;
  }
}

export function saveDbSlug(slugOrDb: string): string {
  const clean = normalizeDbSlug(slugOrDb);
  inMemoryActiveSlug = clean || null;
  if (typeof window !== 'undefined' && clean) {
    try {
      window.localStorage.setItem(ACTIVE_DB_SLUG_KEY, clean);
    } catch (err) {
      console.warn('Failed saving database slug:', err);
    }
  }
  return clean;
}

export function getInMemoryAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setInMemoryAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getInMemoryAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function setInMemoryAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
}

export function clearInMemoryAuth(): void {
  inMemoryAccessToken = null;
}

export function broadcastLogoutAcrossTabs(): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('bodo_auth');
      ch.postMessage({ type: 'LOGOUT', at: Date.now() });
      ch.close();
    }
  } catch (err) {
    console.warn('BroadcastChannel logout dispatch failed:', err);
  }
  try {
    window.localStorage.setItem(LOGOUT_BROADCAST_KEY, String(Date.now()));
  } catch (err) {
    console.warn('Storage logout broadcast failed:', err);
  }
}

export function subscribeToCrossTabLogout(onLogout: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('bodo_auth');
      channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === 'LOGOUT') {
          onLogout();
        }
      };
    }
  } catch (err) {
    console.warn('BroadcastChannel subscription skipped:', err);
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === LOGOUT_BROADCAST_KEY && event.newValue) {
      onLogout();
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      channel.close();
    }
  };
}
