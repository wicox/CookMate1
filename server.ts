import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSession,
  getEffectiveDbConfig,
  getEnvOwner,
  getRedirectUri,
  getSession,
  isAllowedRequestOrigin,
  isSessionOwner,
  renderOAuthCallbackHtml,
  saveSession,
  setRuntimeDbConfig,
  type GitHubUser,
} from './server/oauthHelpers.ts';

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_SCOPE = 'read:user repo';

const OWNER_REPO_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;
const BRANCH_REGEX = /^[a-zA-Z0-9._/-]{1,120}$/;

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function sanitizeJsonPath(rawPath: string): string | null {
  const trimmed = rawPath.trim().replace(/^\/+/, '');
  if (!trimmed || trimmed.length > 200) return null;
  if (trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('?')) return null;
  if (!trimmed.toLowerCase().endsWith('.json')) return null;
  if (!/^[a-zA-Z0-9._/-]+$/.test(trimmed)) return null;
  return trimmed;
}

function encodePathSegments(filePath: string): string {
  return filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function buildGitHubRepoUrl(owner: string, repo: string): string {
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

function buildGitHubFileUrl(owner: string, repo: string, branch: string, filePath: string): string {
  return `${buildGitHubRepoUrl(owner, repo)}/blob/${encodeURIComponent(branch)}/${encodePathSegments(filePath)}`;
}

function githubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Cookmate-PL-Recipe-DB',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGitHubFileJson(
  owner: string,
  repo: string,
  filePath: string,
  branch: string,
  token?: string,
): Promise<
  | { found: true; sha: string; rawText: string }
  | { found: false; status: number; message: string }
> {
  const encodedPath = encodePathSegments(filePath);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  const resp = await fetch(url, { headers: githubHeaders(token) });

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    let msg = `Błąd GitHub API (${resp.status})`;
    try {
      const parsed = JSON.parse(errBody) as { message?: string };
      if (parsed.message) msg = parsed.message;
    } catch {
      // keep fallback message
    }
    return { found: false, status: resp.status, message: msg };
  }

  const data = (await resp.json()) as {
    sha?: string;
    content?: string;
    encoding?: string;
    size?: number;
    type?: string;
  };

  if (data.type !== 'file' || !data.sha) {
    return { found: false, status: 400, message: 'Wskazana ścieżka w repozytorium nie jest plikiem JSON.' };
  }

  if (data.encoding === 'base64' && typeof data.content === 'string' && data.content.length > 0) {
    const rawText = Buffer.from(data.content.replace(/\s+/g, ''), 'base64').toString('utf8');
    return { found: true, sha: data.sha, rawText };
  }

  // Fallback for files larger than 1 MB using Git Blobs API
  const blobUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${encodeURIComponent(data.sha)}`;
  const blobResp = await fetch(blobUrl, { headers: githubHeaders(token) });
  if (!blobResp.ok) {
    return { found: false, status: blobResp.status, message: 'Nie udało się pobrać dużego pliku JSON z GitHub.' };
  }
  const blobData = (await blobResp.json()) as { content?: string; encoding?: string };
  if (blobData.encoding !== 'base64' || typeof blobData.content !== 'string') {
    return { found: false, status: 500, message: 'Nieobsługiwany format zawartości pliku z GitHub.' };
  }
  const rawText = Buffer.from(blobData.content.replace(/\s+/g, ''), 'base64').toString('utf8');
  return { found: true, sha: data.sha, rawText };
}

async function putGitHubFileJson(
  owner: string,
  repo: string,
  filePath: string,
  branch: string,
  token: string,
  jsonString: string,
  commitMessage: string,
  sha?: string,
): Promise<{ ok: true; sha: string; commitSha: string; commitUrl: string } | { ok: false; status: number; message: string }> {
  const encodedPath = encodePathSegments(filePath);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
  const bodyPayload: Record<string, string> = {
    message: commitMessage,
    content: Buffer.from(jsonString, 'utf8').toString('base64'),
    branch,
  };
  if (sha) {
    bodyPayload['sha'] = sha;
  }

  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      ...githubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyPayload),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    let msg = `Błąd zapisu na GitHub (${resp.status})`;
    try {
      const parsed = JSON.parse(errText) as { message?: string };
      if (parsed.message) msg = parsed.message;
    } catch {
      // ignore
    }
    return { ok: false, status: resp.status, message: msg };
  }

  const result = (await resp.json()) as {
    content?: { sha?: string };
    commit?: { sha?: string; html_url?: string };
  };

  return {
    ok: true,
    sha: result.content?.sha || '',
    commitSha: result.commit?.sha || '',
    commitUrl: result.commit?.html_url || '',
  };
}

function getValidatedDbPayload(rawBody: unknown): {
  valid: true;
  recipes: unknown[];
  groups: unknown[];
  shoppingList: unknown[];
  commitMessage: string;
  sha?: string;
} | { valid: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object') {
    return { valid: false, error: 'Nieprawidłowe dane żądania.' };
  }
  const obj = rawBody as Record<string, unknown>;
  if (!Array.isArray(obj['recipes'])) {
    return { valid: false, error: 'Brak poprawnej listy przepisów (recipes).' };
  }
  if (!Array.isArray(obj['groups'])) {
    return { valid: false, error: 'Brak poprawnej listy grup (groups).' };
  }
  const shoppingList = Array.isArray(obj['shoppingList']) ? obj['shoppingList'] : [];
  const rawMessage = typeof obj['commitMessage'] === 'string' ? obj['commitMessage'].trim() : '';
  const commitMessage = (rawMessage || 'Aktualizacja bazy przepisów').slice(0, 140);
  const sha = typeof obj['sha'] === 'string' && obj['sha'].trim() ? obj['sha'].trim() : undefined;

  return {
    valid: true,
    recipes: obj['recipes'],
    groups: obj['groups'],
    shoppingList,
    commitMessage,
    sha,
  };
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));
app.use(cookieParser());

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// 1. GitHub OAuth authorization URL
app.get('/api/auth/url', (_req, res) => {
  const clientId = (process.env['GITHUB_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['GITHUB_CLIENT_SECRET'] || '').trim();
  if (!clientId || !clientSecret) {
    res.status(500).json({
      error: 'Brak konfiguracji GITHUB_CLIENT_ID lub GITHUB_CLIENT_SECRET w Settings > Secrets.',
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: GITHUB_SCOPE,
    state,
  });

  res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
});

// 2. OAuth callback handler (both with and without trailing slash)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Nieprawidłowy lub wygasły stan OAuth'));
    return;
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: (process.env['GITHUB_CLIENT_ID'] || '').trim(),
        client_secret: (process.env['GITHUB_CLIENT_SECRET'] || '').trim(),
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Wymiana tokenu nie powiodła się');
    }

    const userResp = await fetch(`${GITHUB_API_BASE}/user`, {
      headers: githubHeaders(tokenData.access_token),
    });

    if (!userResp.ok) {
      throw new Error('Nie udało się pobrać profilu użytkownika z GitHub');
    }

    const ghUser = (await userResp.json()) as {
      id: number;
      login: string;
      name: string | null;
      avatar_url: string;
    };

    const user: GitHubUser = {
      id: ghUser.id,
      login: ghUser.login,
      name: ghUser.name || null,
      avatarUrl: ghUser.avatar_url || '',
    };

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSession(sessionId, tokenData.access_token, user);

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Wymiana tokenu GitHub nie powiodła się'));
  }
});

// 3. Auth & GitHub DB status (never exposes secrets/tokens)
app.get('/api/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  const clientId = (process.env['GITHUB_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['GITHUB_CLIENT_SECRET'] || '').trim();
  const missingSecrets: string[] = [];
  if (!clientId) missingSecrets.push('GITHUB_CLIENT_ID');
  if (!clientSecret) missingSecrets.push('GITHUB_CLIENT_SECRET');

  const dbConfig = getEffectiveDbConfig();
  const hasReadToken = Boolean((process.env['GITHUB_READ_TOKEN'] || '').trim());
  const ownerConfigured = getEnvOwner();

  res.json({
    oauthConfigured: missingSecrets.length === 0,
    missingSecrets,
    connected: Boolean(session),
    isOwner: isSessionOwner(session?.user),
    user: session?.user || null,
    ownerLock: ownerConfigured || dbConfig?.owner || null,
    dbConfigured: Boolean(dbConfig),
    dbConfig: dbConfig
      ? {
          owner: dbConfig.owner,
          repo: dbConfig.repo,
          path: dbConfig.path,
          branch: dbConfig.branch,
          isFromEnv: dbConfig.isFromEnv,
          repoUrl: buildGitHubRepoUrl(dbConfig.owner, dbConfig.repo),
          fileUrl: buildGitHubFileUrl(dbConfig.owner, dbConfig.repo, dbConfig.branch, dbConfig.path),
        }
      : null,
    hasReadToken,
  });
});

// 4. Logout (CSRF Origin check required for SameSite=None cookie mutation)
app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Zabronione źródło żądania (Origin).' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// 5. Public READ endpoint: loads JSON recipes DB from GitHub (supports private repo via GITHUB_READ_TOKEN or owner session)
app.get('/api/github/recipes', async (req, res) => {
  const dbConfig = getEffectiveDbConfig();
  if (!dbConfig) {
    res.json({
      configured: false,
      found: false,
      message: 'Repozytorium GitHub nie jest jeszcze skonfigurowane.',
    });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  const ownerSessionToken =
    session && isSessionOwner(session.user) ? session.accessToken : undefined;
  const readToken =
    ownerSessionToken || (process.env['GITHUB_READ_TOKEN'] || '').trim() || undefined;

  try {
    const fileRes = await fetchGitHubFileJson(
      dbConfig.owner,
      dbConfig.repo,
      dbConfig.path,
      dbConfig.branch,
      readToken,
    );

    if (!fileRes.found) {
      const isPrivateHint =
        (fileRes.status === 404 || fileRes.status === 401 || fileRes.status === 403) &&
        !readToken;
      res.json({
        configured: true,
        found: false,
        fileMissing: fileRes.status === 404 && Boolean(readToken),
        needsReadToken: isPrivateHint,
        status: fileRes.status,
        message: isPrivateHint
          ? 'Repozytorium jest prywatne lub plik nie istnieje. Zaloguj się jako właściciel albo ustaw GITHUB_READ_TOKEN (tylko do odczytu) dla publicznego podglądu.'
          : fileRes.message,
        dbConfig: {
          owner: dbConfig.owner,
          repo: dbConfig.repo,
          path: dbConfig.path,
          branch: dbConfig.branch,
          repoUrl: buildGitHubRepoUrl(dbConfig.owner, dbConfig.repo),
          fileUrl: buildGitHubFileUrl(dbConfig.owner, dbConfig.repo, dbConfig.branch, dbConfig.path),
        },
      });
      return;
    }

    const parsed = JSON.parse(fileRes.rawText) as {
      recipes?: unknown[];
      groups?: unknown[];
      shoppingList?: unknown[];
      exportedAt?: string;
      updatedBy?: string;
    };

    if (!Array.isArray(parsed.recipes)) {
      res.status(422).json({
        configured: true,
        found: false,
        message: 'Plik JSON w repozytorium nie zawiera poprawnej tablicy recipes.',
      });
      return;
    }

    const sizeBytes = Buffer.byteLength(fileRes.rawText, 'utf8');
    res.json({
      configured: true,
      found: true,
      sha: fileRes.sha,
      exportedAt: parsed.exportedAt || null,
      updatedBy: parsed.updatedBy || null,
      recipesCount: parsed.recipes.length,
      sizeBytes,
      verifiedAt: new Date().toISOString(),
      fileUrl: buildGitHubFileUrl(dbConfig.owner, dbConfig.repo, dbConfig.branch, dbConfig.path),
      repoUrl: buildGitHubRepoUrl(dbConfig.owner, dbConfig.repo),
      dbConfig: {
        owner: dbConfig.owner,
        repo: dbConfig.repo,
        path: dbConfig.path,
        branch: dbConfig.branch,
        repoUrl: buildGitHubRepoUrl(dbConfig.owner, dbConfig.repo),
        fileUrl: buildGitHubFileUrl(dbConfig.owner, dbConfig.repo, dbConfig.branch, dbConfig.path),
      },
      data: {
        recipes: parsed.recipes,
        groups: Array.isArray(parsed.groups) ? parsed.groups : [],
        shoppingList: Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [],
      },
    });
  } catch (err) {
    console.error('GitHub read error:', err);
    res.status(500).json({
      configured: true,
      found: false,
      message: 'Nie udało się odczytać bazy JSON z GitHub.',
    });
  }
});

// 6. Owner-only WRITE endpoint: commits updated recipes JSON directly to GitHub
app.put('/api/github/recipes', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Zabronione źródło żądania (Origin).' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Musisz się zalogować przez GitHub, aby zapisywać zmiany.' });
    return;
  }

  if (!isSessionOwner(session.user)) {
    res.status(403).json({
      error: 'Brak uprawnień. Tylko właściciel bazy może dodawać, edytować lub usuwać przepisy.',
    });
    return;
  }

  const dbConfig = getEffectiveDbConfig();
  if (!dbConfig) {
    res.status(400).json({ error: 'Najpierw wybierz lub utwórz repozytorium GitHub.' });
    return;
  }

  const payload = getValidatedDbPayload(req.body);
  if (!payload.valid) {
    res.status(400).json({ error: payload.error });
    return;
  }

  const savedAt = new Date().toISOString();
  const jsonString = JSON.stringify(
    {
      version: '1.1',
      imageMode: 'embedded',
      exportedAt: savedAt,
      updatedBy: session.user.login,
      recipes: payload.recipes,
      groups: payload.groups,
      shoppingList: payload.shoppingList,
    },
    null,
    2,
  );

  try {
    let targetSha = payload.sha;
    if (!targetSha) {
      const currentFile = await fetchGitHubFileJson(
        dbConfig.owner,
        dbConfig.repo,
        dbConfig.path,
        dbConfig.branch,
        session.accessToken,
      );
      if (currentFile.found) {
        targetSha = currentFile.sha;
      }
    }

    let putRes = await putGitHubFileJson(
      dbConfig.owner,
      dbConfig.repo,
      dbConfig.path,
      dbConfig.branch,
      session.accessToken,
      jsonString,
      payload.commitMessage,
      targetSha,
    );

    // Retry once if SHA conflicted (409)
    if (!putRes.ok && putRes.status === 409) {
      const freshFile = await fetchGitHubFileJson(
        dbConfig.owner,
        dbConfig.repo,
        dbConfig.path,
        dbConfig.branch,
        session.accessToken,
      );
      if (freshFile.found) {
        putRes = await putGitHubFileJson(
          dbConfig.owner,
          dbConfig.repo,
          dbConfig.path,
          dbConfig.branch,
          session.accessToken,
          jsonString,
          payload.commitMessage,
          freshFile.sha,
        );
      }
    }

    if (!putRes.ok) {
      res.status(putRes.status >= 400 && putRes.status < 500 ? putRes.status : 500).json({
        error: putRes.message,
      });
      return;
    }

    res.json({
      ok: true,
      sha: putRes.sha,
      commitSha: putRes.commitSha,
      commitUrl: putRes.commitUrl,
      fileUrl: buildGitHubFileUrl(dbConfig.owner, dbConfig.repo, dbConfig.branch, dbConfig.path),
      repoUrl: buildGitHubRepoUrl(dbConfig.owner, dbConfig.repo),
      recipesCount: payload.recipes.length,
      sizeBytes: Buffer.byteLength(jsonString, 'utf8'),
      updatedBy: session.user.login,
      savedAt,
    });
  } catch (err) {
    console.error('GitHub write error:', err);
    res.status(500).json({ error: 'Błąd zapisu pliku JSON do repozytorium GitHub.' });
  }
});

// 7. Owner-only: list user's GitHub repositories (to pick a private repo in UI)
app.get('/api/github/repos', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Wymagane logowanie przez GitHub.' });
    return;
  }
  if (!isSessionOwner(session.user)) {
    res.status(403).json({ error: 'Brak uprawnień właściciela.' });
    return;
  }

  try {
    const resp = await fetch(
      `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=50&affiliation=owner`,
      { headers: githubHeaders(session.accessToken) },
    );
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Nie udało się pobrać listy repozytoriów.' });
      return;
    }
    const repos = (await resp.json()) as Array<{
      id: number;
      name: string;
      full_name: string;
      private: boolean;
      default_branch: string;
      owner: { login: string };
      html_url: string;
    }>;

    res.json({
      repos: repos.map((r) => ({
        id: r.id,
        owner: r.owner.login,
        name: r.name,
        fullName: r.full_name,
        isPrivate: r.private,
        defaultBranch: r.default_branch || 'main',
        htmlUrl: r.html_url,
      })),
    });
  } catch (err) {
    console.error('GitHub list repos error:', err);
    res.status(500).json({ error: 'Błąd komunikacji z GitHub API.' });
  }
});

// 8. Owner-only: select repository configuration (when not locked by env vars)
app.post('/api/github/config', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Zabronione źródło żądania (Origin).' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Wymagane logowanie przez GitHub.' });
    return;
  }
  if (!isSessionOwner(session.user)) {
    res.status(403).json({ error: 'Brak uprawnień właściciela.' });
    return;
  }

  const currentEnvOwner = getEnvOwner();
  const currentEnvRepo = (process.env['GITHUB_DB_REPO'] || '').trim();
  if (currentEnvOwner && currentEnvRepo) {
    res.status(409).json({
      error: 'Konfiguracja repozytorium jest zablokowana w zmiennych środowiskowych (Settings > Secrets).',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const repoName = typeof body['repo'] === 'string' ? body['repo'].trim() : '';
  const ownerName = typeof body['owner'] === 'string' && body['owner'].trim()
    ? body['owner'].trim()
    : session.user.login;
  const branch = typeof body['branch'] === 'string' && body['branch'].trim()
    ? body['branch'].trim()
    : 'main';
  const rawPath = typeof body['path'] === 'string' ? body['path'] : 'przepisy-baza.json';
  const cleanPath = sanitizeJsonPath(rawPath);

  if (!OWNER_REPO_REGEX.test(ownerName) || !OWNER_REPO_REGEX.test(repoName)) {
    res.status(400).json({ error: 'Nieprawidłowa nazwa właściciela lub repozytorium.' });
    return;
  }
  if (!BRANCH_REGEX.test(branch) || branch.includes('..')) {
    res.status(400).json({ error: 'Nieprawidłowa nazwa gałęzi (branch).' });
    return;
  }
  if (!cleanPath) {
    res.status(400).json({ error: 'Ścieżka musi wskazywać bezpieczny plik .json (np. przepisy-baza.json).' });
    return;
  }

  setRuntimeDbConfig({
    owner: ownerName,
    repo: repoName,
    path: cleanPath,
    branch,
  });

  res.json({
    ok: true,
    dbConfig: {
      owner: ownerName,
      repo: repoName,
      path: cleanPath,
      branch,
      isFromEnv: false,
      repoUrl: buildGitHubRepoUrl(ownerName, repoName),
      fileUrl: buildGitHubFileUrl(ownerName, repoName, branch, cleanPath),
    },
  });
});

// 9. Owner-only: create a brand new PRIVATE GitHub repository and seed it with the JSON database
app.post('/api/github/create-repo', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Zabronione źródło żądania (Origin).' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Wymagane logowanie przez GitHub.' });
    return;
  }
  if (!isSessionOwner(session.user)) {
    res.status(403).json({ error: 'Brak uprawnień właściciela.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const repoName = typeof body['name'] === 'string' && body['name'].trim()
    ? body['name'].trim()
    : 'cookmate-baza';
  const rawPath = typeof body['path'] === 'string' ? body['path'] : 'przepisy-baza.json';
  const cleanPath = sanitizeJsonPath(rawPath) || 'przepisy-baza.json';
  const isPrivate = body['isPrivate'] !== false; // Default to PRIVATE

  if (!OWNER_REPO_REGEX.test(repoName)) {
    res.status(400).json({ error: 'Nieprawidłowa nazwa nowego repozytorium.' });
    return;
  }

  const dbPayload = getValidatedDbPayload({
    recipes: Array.isArray(body['recipes']) ? body['recipes'] : [],
    groups: Array.isArray(body['groups']) ? body['groups'] : [],
    shoppingList: Array.isArray(body['shoppingList']) ? body['shoppingList'] : [],
    commitMessage: 'Inicjalizacja bazy przepisów Cookmate PL',
  });

  if (!dbPayload.valid) {
    res.status(400).json({ error: dbPayload.error });
    return;
  }

  try {
    const createResp = await fetch(`${GITHUB_API_BASE}/user/repos`, {
      method: 'POST',
      headers: {
        ...githubHeaders(session.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: repoName,
        description: 'Prywatna baza danych przepisów Cookmate PL (JSON)',
        private: isPrivate,
        auto_init: false,
      }),
    });

    if (!createResp.ok) {
      const errText = await createResp.text().catch(() => '');
      let msg = `Nie udało się utworzyć repozytorium (${createResp.status})`;
      try {
        const parsed = JSON.parse(errText) as { message?: string };
        if (parsed.message) msg = parsed.message;
      } catch {
        // ignore
      }
      res.status(createResp.status).json({ error: msg });
      return;
    }

    const created = (await createResp.json()) as {
      name: string;
      default_branch: string;
      owner: { login: string };
      html_url: string;
      private: boolean;
    };

    const branch = created.default_branch || 'main';
    const savedAt = new Date().toISOString();
    const initialJson = JSON.stringify(
      {
        version: '1.1',
        imageMode: 'embedded',
        exportedAt: savedAt,
        updatedBy: session.user.login,
        recipes: dbPayload.recipes,
        groups: dbPayload.groups,
        shoppingList: dbPayload.shoppingList,
      },
      null,
      2,
    );

    const putRes = await putGitHubFileJson(
      created.owner.login,
      created.name,
      cleanPath,
      branch,
      session.accessToken,
      initialJson,
      'Inicjalizacja bazy przepisów Cookmate PL',
    );

    if (!putRes.ok) {
      res.status(500).json({ error: `Utworzono repo, ale błąd zapisu JSON: ${putRes.message}` });
      return;
    }

    if (!(getEnvOwner() && (process.env['GITHUB_DB_REPO'] || '').trim())) {
      setRuntimeDbConfig({
        owner: created.owner.login,
        repo: created.name,
        path: cleanPath,
        branch,
      });
    }

    res.json({
      ok: true,
      repo: {
        owner: created.owner.login,
        name: created.name,
        branch,
        path: cleanPath,
        isPrivate: created.private,
        htmlUrl: created.html_url,
      },
      sha: putRes.sha,
      commitSha: putRes.commitSha,
      commitUrl: putRes.commitUrl,
      fileUrl: buildGitHubFileUrl(created.owner.login, created.name, branch, cleanPath),
      repoUrl: buildGitHubRepoUrl(created.owner.login, created.name),
      recipesCount: dbPayload.recipes.length,
      sizeBytes: Buffer.byteLength(initialJson, 'utf8'),
      updatedBy: session.user.login,
      savedAt,
    });
  } catch (err) {
    console.error('GitHub create repo error:', err);
    res.status(500).json({ error: 'Błąd podczas tworzenia repozytorium na GitHub.' });
  }
});

// Mount Vite middleware in dev (or serve dist/ + SPA fallback in production) on 0.0.0.0:3000
async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
