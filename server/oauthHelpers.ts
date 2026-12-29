import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
}

export interface GitHubDbConfig {
  owner: string;
  repo: string;
  path: string;
  branch: string;
  isFromEnv: boolean;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

export interface SessionEntry {
  accessToken: string;
  user: GitHubUser;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
  __githubDbRuntimeConfig?: Omit<GitHubDbConfig, 'isFromEnv'> | null;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveSession(
  sessionId: string,
  accessToken: string,
  user: GitHubUser,
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    accessToken,
    user,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getSession(sessionId: string | undefined): SessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteSession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function getEnvOwner(): string {
  return (process.env['GITHUB_DB_OWNER'] || '').trim();
}

const RUNTIME_CONFIG_FILE = path.resolve('.github-db-config.json');

function loadPersistedRuntimeConfig(): Omit<GitHubDbConfig, 'isFromEnv'> | null {
  try {
    if (!fs.existsSync(RUNTIME_CONFIG_FILE)) return null;
    const raw = fs.readFileSync(RUNTIME_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<Omit<GitHubDbConfig, 'isFromEnv'>>;
    if (
      typeof parsed.owner === 'string' &&
      parsed.owner.trim() &&
      typeof parsed.repo === 'string' &&
      parsed.repo.trim() &&
      typeof parsed.path === 'string' &&
      parsed.path.trim() &&
      typeof parsed.branch === 'string' &&
      parsed.branch.trim()
    ) {
      return {
        owner: parsed.owner.trim(),
        repo: parsed.repo.trim(),
        path: parsed.path.trim(),
        branch: parsed.branch.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getEffectiveDbConfig(): GitHubDbConfig | null {
  const envOwner = getEnvOwner();
  const envRepo = (process.env['GITHUB_DB_REPO'] || '').trim();
  const envPath = (process.env['GITHUB_DB_PATH'] || 'przepisy-baza.json').trim();
  const envBranch = (process.env['GITHUB_DB_BRANCH'] || 'main').trim();

  if (envOwner && envRepo) {
    return {
      owner: envOwner,
      repo: envRepo,
      path: envPath || 'przepisy-baza.json',
      branch: envBranch || 'main',
      isFromEnv: true,
    };
  }

  if (globalStore.__githubDbRuntimeConfig === undefined) {
    globalStore.__githubDbRuntimeConfig = loadPersistedRuntimeConfig();
  }

  const runtime = globalStore.__githubDbRuntimeConfig;
  if (runtime && runtime.owner && runtime.repo) {
    return {
      ...runtime,
      isFromEnv: false,
    };
  }

  return null;
}

export function setRuntimeDbConfig(config: {
  owner: string;
  repo: string;
  path: string;
  branch: string;
}): void {
  const clean = {
    owner: config.owner,
    repo: config.repo,
    path: config.path,
    branch: config.branch,
  };
  globalStore.__githubDbRuntimeConfig = clean;
  try {
    fs.writeFileSync(RUNTIME_CONFIG_FILE, JSON.stringify(clean, null, 2), 'utf8');
  } catch {
    // Non-fatal on read-only filesystems
  }
}

export function isSessionOwner(user: GitHubUser | null | undefined): boolean {
  if (!user) return false;
  const envOwner = getEnvOwner();
  if (envOwner) {
    return user.login.toLowerCase() === envOwner.toLowerCase();
  }
  const activeConfig = getEffectiveDbConfig();
  if (activeConfig) {
    return user.login.toLowerCase() === activeConfig.owner.toLowerCase();
  }
  // No owner configured yet: authenticated GitHub user may claim/initialize their repo
  return true;
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Błąd logowania GitHub' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Połączono z kontem GitHub. To okno zamknie się automatycznie.'
    : 'Nie udało się zalogować przez GitHub. Możesz zamknąć to okno i spróbować ponownie.';

  return `<!doctype html>
<html lang="pl">
  <head><meta charset="utf-8" /><title>Logowanie GitHub</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 24px; color: #1c1917;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
