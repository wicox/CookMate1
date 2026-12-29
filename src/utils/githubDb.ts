import type { Recipe, RecipeGroup, ShoppingItem } from '../types/recipe';

export interface GitHubAuthUser {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
}

export interface GitHubDbConfigInfo {
  owner: string;
  repo: string;
  path: string;
  branch: string;
  isFromEnv?: boolean;
  repoUrl?: string;
  fileUrl?: string;
}

export interface GitHubAuthStatus {
  oauthConfigured: boolean;
  missingSecrets: string[];
  connected: boolean;
  isOwner: boolean;
  user: GitHubAuthUser | null;
  ownerLock: string | null;
  dbConfigured: boolean;
  dbConfig: GitHubDbConfigInfo | null;
  hasReadToken: boolean;
}

export interface GitHubRepoSummary {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
}

export interface GitHubReadResponse {
  configured: boolean;
  found: boolean;
  fileMissing?: boolean;
  needsReadToken?: boolean;
  status?: number;
  message?: string;
  sha?: string;
  exportedAt?: string | null;
  updatedBy?: string | null;
  recipesCount?: number;
  sizeBytes?: number;
  verifiedAt?: string;
  fileUrl?: string;
  repoUrl?: string;
  dbConfig?: GitHubDbConfigInfo;
  data?: {
    recipes: Recipe[];
    groups: RecipeGroup[];
    shoppingList: ShoppingItem[];
  };
}

export interface GitHubWriteResponse {
  ok: boolean;
  sha: string;
  commitSha: string;
  commitUrl: string;
  fileUrl?: string;
  repoUrl?: string;
  recipesCount?: number;
  sizeBytes?: number;
  updatedBy?: string;
  savedAt: string;
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

async function blobToCompressedDataUrl(
  blob: Blob,
  maxWidth = 600,
  maxHeight = 450,
  quality = 0.8
): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Brak kontekstu canvas'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Błąd ładowania obrazu'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function ensureEmbeddedThumbnails(recipes: Recipe[]): Promise<Recipe[]> {
  return Promise.all(
    recipes.map(async (recipe) => {
      const thumb = recipe.thumbnail;
      if (!thumb || thumb.startsWith('data:image/')) return recipe;
      try {
        const res = await fetch(thumb);
        if (!res.ok) return recipe;
        const blob = await res.blob();
        const dataUrl = await blobToCompressedDataUrl(blob);
        return { ...recipe, thumbnail: dataUrl };
      } catch {
        return recipe;
      }
    })
  );
}

export async function fetchGitHubAuthStatus(): Promise<GitHubAuthStatus> {
  const resp = await fetch('/api/auth/status', { credentials: 'include' });
  if (!resp.ok) {
    throw new Error('Nie udało się sprawdzić statusu połączenia z GitHub.');
  }
  return (await resp.json()) as GitHubAuthStatus;
}

export async function fetchGitHubOAuthUrl(): Promise<string> {
  const resp = await fetch('/api/auth/url', { credentials: 'include' });
  const data = (await resp.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!resp.ok || !data.url) {
    throw new Error(data.error || 'Nie udało się rozpocząć logowania GitHub.');
  }
  return data.url;
}

export async function logoutGitHub(): Promise<void> {
  const resp = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Nie udało się wylogować.');
  }
}

export async function fetchRecipesFromGitHub(): Promise<GitHubReadResponse> {
  const resp = await fetch('/api/github/recipes', { credentials: 'include' });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(data.message || data.error || 'Błąd pobierania przepisów z GitHub.');
  }
  return (await resp.json()) as GitHubReadResponse;
}

export async function saveRecipesToGitHub(params: {
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList: ShoppingItem[];
  commitMessage: string;
  sha?: string;
}): Promise<GitHubWriteResponse> {
  const embeddedRecipes = await ensureEmbeddedThumbnails(params.recipes);
  const resp = await fetch('/api/github/recipes', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipes: embeddedRecipes,
      groups: params.groups,
      shoppingList: params.shoppingList,
      commitMessage: params.commitMessage,
      sha: params.sha,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as GitHubWriteResponse & { error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Nie udało się zapisać zmian w repozytorium GitHub.');
  }
  return data;
}

export async function listGitHubRepos(): Promise<GitHubRepoSummary[]> {
  const resp = await fetch('/api/github/repos', { credentials: 'include' });
  const data = (await resp.json().catch(() => ({}))) as {
    repos?: GitHubRepoSummary[];
    error?: string;
  };
  if (!resp.ok || !Array.isArray(data.repos)) {
    throw new Error(data.error || 'Nie udało się pobrać listy repozytoriów.');
  }
  return data.repos;
}

export async function saveGitHubDbConfig(config: {
  owner: string;
  repo: string;
  path: string;
  branch: string;
}): Promise<{ ok: boolean; dbConfig: GitHubDbConfigInfo }> {
  const resp = await fetch('/api/github/config', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    dbConfig?: GitHubDbConfigInfo;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.dbConfig) {
    throw new Error(data.error || 'Nie udało się zapisać konfiguracji repozytorium.');
  }
  return { ok: true, dbConfig: data.dbConfig };
}

export async function createPrivateGitHubRepo(params: {
  name: string;
  path: string;
  isPrivate: boolean;
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList: ShoppingItem[];
}): Promise<{
  ok: boolean;
  repo: { owner: string; name: string; branch: string; path: string; isPrivate: boolean; htmlUrl: string };
  sha: string;
  commitUrl: string;
  fileUrl?: string;
  repoUrl?: string;
  recipesCount?: number;
  sizeBytes?: number;
  savedAt: string;
}> {
  const embeddedRecipes = await ensureEmbeddedThumbnails(params.recipes);
  const resp = await fetch('/api/github/create-repo', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      recipes: embeddedRecipes,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    repo?: { owner: string; name: string; branch: string; path: string; isPrivate: boolean; htmlUrl: string };
    sha?: string;
    commitUrl?: string;
    fileUrl?: string;
    repoUrl?: string;
    recipesCount?: number;
    sizeBytes?: number;
    savedAt?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.repo) {
    throw new Error(data.error || 'Nie udało się utworzyć repozytorium GitHub.');
  }
  return {
    ok: true,
    repo: data.repo,
    sha: data.sha || '',
    commitUrl: data.commitUrl || '',
    fileUrl: data.fileUrl,
    repoUrl: data.repoUrl,
    recipesCount: data.recipesCount,
    sizeBytes: data.sizeBytes,
    savedAt: data.savedAt || new Date().toISOString(),
  };
}
