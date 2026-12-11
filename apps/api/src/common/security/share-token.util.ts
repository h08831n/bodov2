import { createHash, randomBytes } from 'node:crypto';

export const MIN_SHARE_TOKEN_BYTES = 32;
// 32 bytes base64url is 43 characters
export const MIN_SHARE_TOKEN_LENGTH = 40;

/**
 * Generates a cryptographically secure random share token (>= 32 bytes) encoded as base64url
 * and its SHA-256 hex digest for storage. Plaintext tokens are never persisted in the database.
 */
export function generateShareToken(): { token: string; tokenHash: string } {
  const token = randomBytes(MIN_SHARE_TOKEN_BYTES).toString('base64url');
  return {
    token,
    tokenHash: hashShareToken(token),
  };
}

export function hashShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isPlausibleShareToken(token: string): boolean {
  if (!token || token.length < MIN_SHARE_TOKEN_LENGTH || token.length > 256) {
    return false;
  }
  return /^[A-Za-z0-9_-]+$/.test(token);
}
