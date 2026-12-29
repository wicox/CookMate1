import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Lock,
  Unlock,
  Cloud,
  RefreshCw,
  LogOut,
  Check,
  AlertCircle,
  Plus,
  ExternalLink,
  Copy,
  Database,
  Save,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type { Recipe, RecipeGroup, ShoppingItem } from '../types/recipe';
import {
  createPrivateGitHubRepo,
  fetchGitHubOAuthUrl,
  isTrustedOAuthOrigin,
  listGitHubRepos,
  logoutGitHub,
  saveGitHubDbConfig,
  type GitHubAuthStatus,
  type GitHubRepoSummary,
} from '../utils/githubDb';

interface GitHubDbModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: GitHubAuthStatus | null;
  isSyncing: boolean;
  lastSavedAt: string | null;
  lastCommitUrl: string | null;
  lastFileUrl: string | null;
  lastSavedCount: number | null;
  lastFileSizeBytes: number | null;
  lastError: string | null;
  autoSyncEnabled: boolean;
  onToggleAutoSync: (enabled: boolean) => void;
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList: ShoppingItem[];
  onRefreshStatus: () => Promise<GitHubAuthStatus | null>;
  onPullFromGitHub: () => Promise<void>;
  onPushToGitHub: (commitMessage?: string) => Promise<void>;
  onRepoInitialized: (info: {
    sha: string;
    savedAt: string;
    commitUrl: string;
    fileUrl?: string;
    recipesCount?: number;
    sizeBytes?: number;
  }) => Promise<void>;
}

export const GitHubDbModal: React.FC<GitHubDbModalProps> = ({
  isOpen,
  onClose,
  status,
  isSyncing,
  lastSavedAt,
  lastCommitUrl,
  lastFileUrl,
  lastSavedCount,
  lastFileSizeBytes,
  lastError,
  autoSyncEnabled,
  onToggleAutoSync,
  recipes,
  groups,
  shoppingList,
  onRefreshStatus,
  onPullFromGitHub,
  onPushToGitHub,
  onRepoInitialized,
}) => {
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedCallback, setCopiedCallback] = useState(false);

  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepoFull, setSelectedRepoFull] = useState('');
  const [customPath, setCustomPath] = useState('przepisy-baza.json');
  const [customBranch, setCustomBranch] = useState('main');
  const [newRepoName, setNewRepoName] = useState('cookmate-baza');
  const [isCreatingRepo, setIsCreatingRepo] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setErrorMsg('');
        setSuccessMsg('Pomyślnie zalogowano przez GitHub!');
        const updated = await onRefreshStatus();
        if (updated?.isOwner && updated.dbConfigured) {
          await onPullFromGitHub();
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setErrorMsg(event.data.error || 'Logowanie GitHub nie powiodło się.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onRefreshStatus, onPullFromGitHub]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (status?.dbConfig) {
      setSelectedRepoFull(`${status.dbConfig.owner}/${status.dbConfig.repo}`);
      setCustomPath(status.dbConfig.path || 'przepisy-baza.json');
      setCustomBranch(status.dbConfig.branch || 'main');
    }
  }, [isOpen, status?.dbConfig]);

  useEffect(() => {
    if (!isOpen || !status?.connected || !status.isOwner) return;
    let cancelled = false;
    setLoadingRepos(true);
    listGitHubRepos()
      .then((list) => {
        if (!cancelled) {
          setRepos(list);
          if (!selectedRepoFull && list.length > 0 && !status.dbConfig) {
            const existingPrivate = list.find((r) => r.isPrivate) || list[0];
            setSelectedRepoFull(existingPrivate.fullName);
            setCustomBranch(existingPrivate.defaultBranch || 'main');
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg((err as Error).message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRepos(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, status?.connected, status?.isOwner]);

  if (!isOpen) return null;

  const callbackUrl = `${window.location.origin}/auth/callback`;

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConnectGitHub = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setConnecting(true);
    try {
      const authUrl = await fetchGitHubOAuthUrl();
      const popup = window.open(authUrl, 'github_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        setErrorMsg('Przeglądarka zablokowała wyskakujące okno. Zezwól na pop-upy dla tej strony.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        const latest = await onRefreshStatus();
        if (latest?.connected) {
          setSuccessMsg('Połączono z kontem GitHub.');
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setErrorMsg((err as Error).message);
    }
  };

  const handleLogout = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await logoutGitHub();
      await onRefreshStatus();
      setSuccessMsg('Wylogowano z GitHub. Aplikacja działa teraz w trybie tylko do odczytu.');
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleConnectSelectedRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepoFull) {
      setErrorMsg('Wybierz repozytorium z listy.');
      return;
    }
    const [owner, repo] = selectedRepoFull.split('/');
    setErrorMsg('');
    setSuccessMsg('');
    setIsSavingConfig(true);
    try {
      await saveGitHubDbConfig({
        owner,
        repo,
        path: customPath.trim() || 'przepisy-baza.json',
        branch: customBranch.trim() || 'main',
      });
      await onRefreshStatus();
      await onPullFromGitHub();
      setSuccessMsg(`Połączono z bazą ${owner}/${repo} (${customPath.trim() || 'przepisy-baza.json'}).`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleCreatePrivateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsCreatingRepo(true);
    try {
      const created = await createPrivateGitHubRepo({
        name: newRepoName.trim() || 'cookmate-baza',
        path: customPath.trim() || 'przepisy-baza.json',
        isPrivate: true,
        recipes,
        groups,
        shoppingList,
      });
      await onRefreshStatus();
      await onRepoInitialized({
        sha: created.sha,
        savedAt: created.savedAt,
        commitUrl: created.commitUrl,
        fileUrl: created.fileUrl,
        recipesCount: created.recipesCount,
        sizeBytes: created.sizeBytes,
      });
      setSuccessMsg(
        `Utworzono prywatne repozytorium ${created.repo.owner}/${created.repo.name} i zapisano ${recipes.length} przepisów.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setIsCreatingRepo(false);
    }
  };

  const handleManualPull = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await onPullFromGitHub();
      setSuccessMsg('Pobrano najnowszą wersję przepisów z GitHub.');
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleManualPush = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await onPushToGitHub('Ręczny zapis bazy przepisów');
      setSuccessMsg('Zapisano aktualną bazę przepisów (ze zdjęciami) na GitHub.');
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-400 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif-culinary text-lg font-bold text-stone-900">
                Prywatna baza JSON na GitHub
              </h2>
              <p className="text-[11px] text-stone-500">
                Przepisy mogą być publiczne — tylko Ty jako zalogowany możesz je zmieniać
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition-colors"
            aria-label="Zamknij"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {(errorMsg || lastError) && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg || lastError}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-start gap-2 font-medium">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Diagnostic Checklist */}
          <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Stan połączenia z bazą na GitHub
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              <div className="flex items-center gap-2">
                {status?.oauthConfigured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                )}
                <span className={status?.oauthConfigured ? 'text-stone-800 font-medium' : 'text-red-700 font-semibold'}>
                  Klucze GitHub OAuth {status?.oauthConfigured ? '(OK)' : '(brak)'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {status?.connected && status.isOwner ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span className={status?.connected && status.isOwner ? 'text-stone-800 font-medium' : 'text-stone-600'}>
                  Logowanie właściciela {status?.connected && status.isOwner ? `(@${status.user?.login})` : '(niezalogowany)'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {status?.dbConfig ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                )}
                <span className={status?.dbConfig ? 'text-stone-800 font-medium' : 'text-red-700 font-semibold'}>
                  Plik JSON na GitHub {status?.dbConfig ? '(połączony)' : '(niepołączony)'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {status?.hasReadToken ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span className={status?.hasReadToken ? 'text-stone-800 font-medium' : 'text-stone-600'}>
                  Odczyt bez logowania {status?.hasReadToken ? '(OK)' : '(brak tokenu)'}
                </span>
              </div>
            </div>
            {!status?.dbConfig && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 leading-relaxed">
                <strong>Dlaczego na innym urządzeniu nie widać zmian?</strong> Bo przepisy są obecnie zapisane wyłącznie lokalnie w pamięci tej przeglądarki. Dopiero po skonfigurowaniu kluczy OAuth i połączeniu repozytorium plik JSON pojawi się na Twoim koncie GitHub.
              </p>
            )}
          </div>

          {/* Account & Access Status */}
          <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
            {status?.connected && status.user ? (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  {status.user.avatarUrl ? (
                    <img
                      src={status.user.avatarUrl}
                      alt={status.user.login}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full border border-stone-300 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-stone-800 text-white flex items-center justify-center font-bold shrink-0">
                      {status.user.login.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 truncate">
                      {status.user.name || status.user.login} (@{status.user.login})
                    </p>
                    <p className="text-xs flex items-center gap-1.5 mt-0.5">
                      {status.isOwner ? (
                        <>
                          <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 font-semibold">
                            Właściciel — możesz dodawać, edytować i usuwać
                          </span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                          <span className="text-amber-700 font-semibold">
                            Tryb tylko do odczytu (właściciel: @{status.ownerLock})
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-stone-700 bg-white border border-stone-300 hover:bg-stone-100 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Wyloguj
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">
                      {status?.dbConfigured
                        ? 'Tryb publiczny — tylko do odczytu'
                        : 'Połącz swoje konto GitHub'}
                    </h3>
                    <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                      Osoby odwiedzające stronę mogą przeglądać przepisy, ale plik JSON na GitHub może zmieniać wyłącznie zalogowany właściciel.
                    </p>
                  </div>
                </div>

                {status?.oauthConfigured ? (
                  <button
                    type="button"
                    onClick={handleConnectGitHub}
                    disabled={connecting}
                    className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Cloud className="w-4 h-4 text-amber-400" />
                    {connecting ? 'Łączenie z GitHub...' : 'Zaloguj się przez GitHub (właściciel)'}
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                    <p className="font-bold">Wymagana jednorazowa konfiguracja GitHub OAuth:</p>
                    <ol className="list-decimal list-inside space-y-1 text-amber-900/90 leading-relaxed">
                      <li>
                        Otwórz <strong>GitHub → Settings → Developer settings → OAuth Apps</strong> i utwórz aplikację.
                      </li>
                      <li>
                        W polu <em>Authorization callback URL</em> wklej:
                        <div className="mt-1 flex items-center gap-1.5">
                          <code className="flex-1 bg-white px-2.5 py-1.5 rounded-lg border border-amber-200 text-[11px] font-mono break-all">
                            {callbackUrl}
                          </code>
                          <button
                            type="button"
                            onClick={handleCopyCallback}
                            className="p-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 shrink-0"
                            title="Kopiuj adres"
                          >
                            {copiedCallback ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </li>
                      <li>
                        W AI Studio w <strong>Settings → Secrets</strong> dodaj:
                        <div className="mt-1 font-mono text-[11px] text-amber-950">
                          GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET
                        </div>
                        <div className="text-[11px] text-amber-800 mt-0.5">
                          Opcjonalnie (dla stałej blokady właściciela i publicznego podglądu prywatnego repo):{' '}
                          <span className="font-mono">GITHUB_DB_OWNER, GITHUB_DB_REPO, GITHUB_READ_TOKEN</span>
                        </div>
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Current DB status & manual sync */}
          {status?.dbConfig && (
            <div className="p-4 rounded-2xl bg-white border border-stone-200 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Lokalizacja pliku bazy na GitHub
                  </h3>
                  <p className="text-sm font-bold text-stone-900 mt-0.5 font-mono break-all">
                    {status.dbConfig.owner}/{status.dbConfig.repo}
                  </p>
                  <p className="text-[11px] text-stone-600 mt-0.5 break-all">
                    Plik: <span className="font-mono font-semibold text-stone-900">{status.dbConfig.path}</span> · Gałąź:{' '}
                    <span className="font-mono text-stone-800">{status.dbConfig.branch}</span>
                    {!status.dbConfig.isFromEnv && (
                      <span className="text-amber-700"> · Aby inne urządzenia po restarcie zawsze widziały to repo, ustaw <span className="font-mono">GITHUB_DB_OWNER</span> i <span className="font-mono">GITHUB_DB_REPO</span> w Secrets</span>
                    )}
                  </p>
                  {!status.hasReadToken && (
                    <p className="text-[11px] text-amber-800 mt-1">
                      Dla prywatnego repozytorium inne urządzenia (niezalogowane) zobaczą przepisy dopiero po ustawieniu <span className="font-mono">GITHUB_READ_TOKEN</span> (tylko odczyt) w AI Studio → Settings → Secrets.
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {(lastFileUrl || status.dbConfig.fileUrl) && (
                    <a
                      href={lastFileUrl || status.dbConfig.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      Otwórz plik JSON
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {lastCommitUrl && (
                    <a
                      href={lastCommitUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline"
                    >
                      Ostatni commit
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-stone-50 border border-stone-200 rounded-xl px-3 py-2">
                <div>
                  <span className="text-stone-500">Ostatni zapis / sprawdzenie:</span>{' '}
                  <strong className="text-stone-800">
                    {lastSavedAt ? new Date(lastSavedAt).toLocaleString('pl-PL') : 'jeszcze nie sprawdzono'}
                  </strong>
                </div>
                <div>
                  <span className="text-stone-500">W pliku na GitHub:</span>{' '}
                  <strong className="text-stone-800">
                    {lastSavedCount !== null
                      ? `${lastSavedCount} przepisów${lastFileSizeBytes ? ` (${Math.max(1, Math.round(lastFileSizeBytes / 1024))} KB)` : ''}`
                      : 'niezweryfikowane'}
                  </strong>
                </div>
              </div>

              {status.isOwner && (
                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={autoSyncEnabled}
                    onChange={(e) => onToggleAutoSync(e.target.checked)}
                    className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>Automatycznie zapisuj każdą zmianę (dodanie, edycję, usunięcie) na GitHub</span>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handleManualPull}
                  className="py-2 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 disabled:opacity-50 text-stone-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  Sprawdź / pobierz z GitHub
                </button>

                {status.isOwner && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={handleManualPush}
                    className="py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSyncing ? 'Zapisywanie...' : 'Zapisz teraz na GitHub'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Owner Repository Setup (when logged in as owner and not locked by env) */}
          {status?.connected && status.isOwner && !status.dbConfig?.isFromEnv && (
            <div className="space-y-4">
              {/* Option A: Create new private repo */}
              <form
                onSubmit={handleCreatePrivateRepo}
                className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3"
              >
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-amber-700" />
                    Utwórz nowe prywatne repozytorium bazy
                  </h3>
                  <p className="text-[11px] text-amber-900/80 mt-0.5">
                    Automatycznie utworzy prywatne repozytorium na Twoim GitHubie i zapisze w nim aktualne przepisy ({recipes.length}).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newRepoName}
                    onChange={(e) => setNewRepoName(e.target.value)}
                    placeholder="Nazwa repo (np. cookmate-baza)"
                    className="text-xs px-3 py-2 rounded-xl border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <input
                    type="text"
                    value={customPath}
                    onChange={(e) => setCustomPath(e.target.value)}
                    placeholder="Plik JSON (np. przepisy-baza.json)"
                    className="text-xs px-3 py-2 rounded-xl border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isCreatingRepo || isSyncing}
                  className="w-full py-2 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                >
                  {isCreatingRepo
                    ? 'Tworzenie prywatnego repozytorium...'
                    : 'Utwórz prywatne repo i zapisz przepisy'}
                </button>
              </form>

              {/* Option B: Pick existing repo */}
              <form
                onSubmit={handleConnectSelectedRepo}
                className="p-4 rounded-2xl bg-white border border-stone-200 space-y-3"
              >
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Lub wybierz istniejące repozytorium
                </h3>

                <select
                  value={selectedRepoFull}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedRepoFull(val);
                    const found = repos.find((r) => r.fullName === val);
                    if (found) setCustomBranch(found.defaultBranch || 'main');
                  }}
                  disabled={loadingRepos}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-stone-300 bg-white"
                >
                  <option value="">
                    {loadingRepos ? 'Ładowanie listy repozytoriów...' : '— Wybierz repozytorium —'}
                  </option>
                  {repos.map((r) => (
                    <option key={r.id} value={r.fullName}>
                      {r.isPrivate ? '🔒 ' : '🌐 '}
                      {r.fullName}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customPath}
                    onChange={(e) => setCustomPath(e.target.value)}
                    placeholder="przepisy-baza.json"
                    className="text-xs px-3 py-2 rounded-xl border border-stone-300 bg-white"
                  />
                  <input
                    type="text"
                    value={customBranch}
                    onChange={(e) => setCustomBranch(e.target.value)}
                    placeholder="main"
                    className="text-xs px-3 py-2 rounded-xl border border-stone-300 bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingConfig || !selectedRepoFull}
                  className="w-full py-2 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  {isSavingConfig ? 'Łączenie...' : 'Użyj wybranego repozytorium'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
