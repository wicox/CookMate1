import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Filter,
  Plus,
  BookOpen,
  FolderHeart,
  ShoppingCart,
  Printer,
  FileText,
  FileJson,
  Smartphone,
  Sparkles,
  ChefHat,
  Tag,
  ArrowRight,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Lock,
  Database,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  Recipe,
  RecipeGroup,
  ShoppingItem,
  ViewMode,
  AppTab,
  Ingredient,
} from './types/recipe';
import {
  INITIAL_RECIPES,
  INITIAL_GROUPS,
  INITIAL_SHOPPING,
} from './data/initialData';
import { Header } from './components/Header';
import { RecipeCard } from './components/RecipeCard';
import { RecipeDetail } from './components/RecipeDetail';
import { ShoppingList } from './components/ShoppingList';
import { RecipeFormModal } from './components/RecipeFormModal';
import { A4PrintModal } from './components/A4PrintModal';
import { JsonSyncModal } from './components/JsonSyncModal';
import { GroupManager } from './components/GroupManager';
import { MobileSimulator } from './components/MobileSimulator';
import { exportRecipeToDocx } from './utils/docxExport';
import { exportSingleRecipeToJson } from './utils/jsonSync';
import {
  executeCompilationWorkflow,
  type CompilationReport,
} from './utils/compilationWorkflow';
import { CompilationWorkflowModal } from './components/CompilationWorkflowModal';
import { GitHubDbModal } from './components/GitHubDbModal';
import {
  fetchGitHubAuthStatus,
  fetchRecipesFromGitHub,
  saveRecipesToGitHub,
  type GitHubAuthStatus,
} from './utils/githubDb';

const STORAGE_KEYS = {
  RECIPES: 'cookmate_recipes_v1',
  GROUPS: 'cookmate_groups_v1',
  SHOPPING: 'cookmate_shopping_v1',
  VIEW_MODE: 'cookmate_view_mode_v1',
  GITHUB_AUTOSYNC: 'cookmate_github_autosync_v1',
};

export default function App() {
  // Load initial data from localStorage if available
  const [recipes, setRecipes] = useState<Recipe[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.RECIPES);
      return stored ? JSON.parse(stored) : INITIAL_RECIPES;
    } catch {
      return INITIAL_RECIPES;
    }
  });

  const [groups, setGroups] = useState<RecipeGroup[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.GROUPS);
      return stored ? JSON.parse(stored) : INITIAL_GROUPS;
    } catch {
      return INITIAL_GROUPS;
    }
  });

  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SHOPPING);
      return stored ? JSON.parse(stored) : INITIAL_SHOPPING;
    } catch {
      return INITIAL_SHOPPING;
    }
  });

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.VIEW_MODE);
      return (stored as ViewMode) || 'desktop';
    } catch {
      return 'desktop';
    }
  });

  // Navigation & Filtering
  const [currentTab, setCurrentTab] = useState<AppTab>('recipes');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [isRecipeFormOpen, setIsRecipeFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [isPrintA4Open, setIsPrintA4Open] = useState(false);
  const [recipeForPrint, setRecipeForPrint] = useState<Recipe | null>(null);
  const [isJsonSyncOpen, setIsJsonSyncOpen] = useState(false);
  const [isGroupsModalOpen, setIsGroupsModalOpen] = useState(false);
  const [initialEditGroupId, setInitialEditGroupId] = useState<string | null>(null);
  const [isCompilationModalOpen, setIsCompilationModalOpen] = useState(false);
  const [recipePendingDelete, setRecipePendingDelete] = useState<Recipe | null>(null);

  // Drag & Reorder state
  const [draggedRecipeId, setDraggedRecipeId] = useState<string | null>(null);
  const [dragOverRecipeId, setDragOverRecipeId] = useState<string | null>(null);
  const [draggedGroupId, setDraggedGroupId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [moveToast, setMoveToast] = useState<string | null>(null);

  // Compilation Workflow State
  const [compilationReport, setCompilationReport] = useState<CompilationReport | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [autoCompileOnSync, setAutoCompileOnSync] = useState(true);
  const [compilationToast, setCompilationToast] = useState<string | null>(null);

  // GitHub JSON Database State
  const [githubStatus, setGithubStatus] = useState<GitHubAuthStatus | null>(null);
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState(false);
  const [githubSyncing, setGithubSyncing] = useState(false);
  const [githubLastSavedAt, setGithubLastSavedAt] = useState<string | null>(null);
  const [githubLastCommitUrl, setGithubLastCommitUrl] = useState<string | null>(null);
  const [githubLastFileUrl, setGithubLastFileUrl] = useState<string | null>(null);
  const [githubLastSavedCount, setGithubLastSavedCount] = useState<number | null>(null);
  const [githubLastFileSizeBytes, setGithubLastFileSizeBytes] = useState<number | null>(null);
  const [githubLastError, setGithubLastError] = useState<string | null>(null);
  const [githubAutoSync, setGithubAutoSync] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.GITHUB_AUTOSYNC);
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });

  const githubShaRef = useRef<string | undefined>(undefined);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const githubStatusRef = useRef<GitHubAuthStatus | null>(null);
  const recipesRef = useRef<Recipe[]>(recipes);
  const groupsRef = useRef<RecipeGroup[]>(groups);
  const shoppingRef = useRef<ShoppingItem[]>(shoppingList);

  useEffect(() => {
    githubStatusRef.current = githubStatus;
  }, [githubStatus]);

  useEffect(() => {
    recipesRef.current = recipes;
  }, [recipes]);

  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);

  useEffect(() => {
    shoppingRef.current = shoppingList;
  }, [shoppingList]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.GITHUB_AUTOSYNC, String(githubAutoSync));
    } catch {
      // ignore
    }
  }, [githubAutoSync]);

  const isGitHubDbActive = Boolean(githubStatus?.dbConfigured);
  const canEdit = !isGitHubDbActive || Boolean(githubStatus?.isOwner);

  // Execute compilation workflow
  const triggerCompilation = async (
    recs: Recipe[],
    grps: RecipeGroup[],
    shop: ShoppingItem[],
    trigger: CompilationReport['trigger'] = 'manual'
  ) => {
    setIsCompiling(true);
    try {
      const rep = await executeCompilationWorkflow(recs, grps, shop, trigger);
      setCompilationReport(rep);
      const msg = `Skompilowano bazę w ${rep.totalDurationMs} ms (${rep.recipesCount} przepisów, ~${rep.totalThumbnailSizeKb} KB grafik)`;
      setCompilationToast(msg);
      setTimeout(() => setCompilationToast(null), 3500);
      return rep;
    } finally {
      setIsCompiling(false);
    }
  };

  const showQuickMoveToast = useCallback((message: string) => {
    setMoveToast(message);
    setTimeout(() => setMoveToast(null), 2600);
  }, []);

  const refreshGitHubStatus = useCallback(async (): Promise<GitHubAuthStatus | null> => {
    try {
      const status = await fetchGitHubAuthStatus();
      setGithubStatus(status);
      githubStatusRef.current = status;
      return status;
    } catch {
      return null;
    }
  }, []);

  const pullFromGitHub = useCallback(async (showFeedback = false) => {
    setGithubSyncing(true);
    setGithubLastError(null);
    try {
      const res = await fetchRecipesFromGitHub();
      if (!res.configured) return;
      if (res.found && res.data) {
        const remoteRecipes = Array.isArray(res.data.recipes) ? res.data.recipes : [];
        const remoteGroups = Array.isArray(res.data.groups) ? res.data.groups : [];
        const remoteShopping = Array.isArray(res.data.shoppingList) ? res.data.shoppingList : [];
        setRecipes(remoteRecipes);
        recipesRef.current = remoteRecipes;
        if (remoteGroups.length > 0) {
          setGroups(remoteGroups);
          groupsRef.current = remoteGroups;
        }
        if (remoteShopping.length > 0) {
          setShoppingList(remoteShopping);
          shoppingRef.current = remoteShopping;
        }
        setSelectedRecipe((prev) =>
          prev ? remoteRecipes.find((r) => r.id === prev.id) || null : null
        );
        githubShaRef.current = res.sha;
        setGithubLastSavedAt(res.exportedAt || res.verifiedAt || new Date().toISOString());
        setGithubLastFileUrl(res.fileUrl || res.dbConfig?.fileUrl || null);
        setGithubLastSavedCount(typeof res.recipesCount === 'number' ? res.recipesCount : remoteRecipes.length);
        setGithubLastFileSizeBytes(typeof res.sizeBytes === 'number' ? res.sizeBytes : null);
        setGithubLastError(null);
        if (showFeedback) {
          showQuickMoveToast(`Zweryfikowano plik na GitHub: ${remoteRecipes.length} przepisów`);
        }
      } else {
        const reason =
          res.message ||
          (res.needsReadToken
            ? 'Repozytorium prywatne: zaloguj się jako właściciel lub ustaw GITHUB_READ_TOKEN.'
            : 'Nie znaleziono pliku JSON w repozytorium GitHub.');
        setGithubLastError(reason);
        setGithubLastSavedCount(null);
        if (res.dbConfig?.fileUrl) {
          setGithubLastFileUrl(res.dbConfig.fileUrl);
        }
        if (showFeedback) {
          showQuickMoveToast(reason);
        }
      }
    } catch (err) {
      const msg = (err as Error).message || 'Błąd odczytu bazy z GitHub.';
      setGithubLastError(msg);
      if (showFeedback) {
        showQuickMoveToast(`Błąd GitHub: ${msg}`);
      }
    } finally {
      setGithubSyncing(false);
    }
  }, [showQuickMoveToast]);

  const queueGitHubSave = useCallback(
    (
      nextRecipes: Recipe[],
      nextGroups: RecipeGroup[],
      nextShopping: ShoppingItem[],
      commitMessage: string
    ): Promise<void> => {
      const task = saveQueueRef.current.then(async () => {
        const st = githubStatusRef.current;
        if (!st?.dbConfigured || !st.isOwner) return;
        setGithubSyncing(true);
        setGithubLastError(null);
        try {
          const result = await saveRecipesToGitHub({
            recipes: nextRecipes,
            groups: nextGroups,
            shoppingList: nextShopping,
            commitMessage,
            sha: githubShaRef.current,
          });
          githubShaRef.current = result.sha;
          setGithubLastSavedAt(result.savedAt);
          setGithubLastCommitUrl(result.commitUrl);
          if (result.fileUrl) setGithubLastFileUrl(result.fileUrl);
          setGithubLastSavedCount(
            typeof result.recipesCount === 'number' ? result.recipesCount : nextRecipes.length
          );
          setGithubLastFileSizeBytes(
            typeof result.sizeBytes === 'number' ? result.sizeBytes : null
          );
          setGithubLastError(null);
          showQuickMoveToast(`Zapisano na GitHub (${nextRecipes.length} przepisów)`);
        } catch (err) {
          const msg = (err as Error).message || 'Nie udało się zapisać pliku na GitHub.';
          setGithubLastError(msg);
          showQuickMoveToast(`Błąd zapisu GitHub: ${msg}`);
          throw err;
        } finally {
          setGithubSyncing(false);
        }
      });
      saveQueueRef.current = task.catch(() => {});
      return task;
    },
    [showQuickMoveToast]
  );

  const scheduleGitHubSave = useCallback(
    (
      nextRecipes: Recipe[],
      nextGroups: RecipeGroup[],
      nextShopping: ShoppingItem[],
      commitMessage: string
    ) => {
      const st = githubStatusRef.current;
      if (!st?.dbConfigured) {
        showQuickMoveToast('Zapisano tylko lokalnie w przeglądarce (brak połączenia z GitHub)');
        return;
      }
      if (!st.isOwner) return;
      if (!githubAutoSync) {
        showQuickMoveToast('Auto-zapis na GitHub wyłączony — kliknij „Zapisz teraz”');
        return;
      }
      void queueGitHubSave(nextRecipes, nextGroups, nextShopping, commitMessage).catch(() => {});
    },
    [githubAutoSync, queueGitHubSave, showQuickMoveToast]
  );

  // Initial compilation and GitHub status/data load on mount
  useEffect(() => {
    triggerCompilation(recipes, groups, shoppingList, 'manual');
    (async () => {
      const st = await refreshGitHubStatus();
      if (st?.dbConfigured) {
        try {
          await pullFromGitHub(false);
        } catch {
          // keep local snapshot if remote read fails
        }
      }
    })();
  }, []);

  // Persistence Effects
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.RECIPES, JSON.stringify(recipes));
    } catch (e) {
      console.warn('Storage quota exceeded for recipes', e);
    }
  }, [recipes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(groups));
    } catch (e) {
      console.warn('Storage quota error', e);
    }
  }, [groups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SHOPPING, JSON.stringify(shoppingList));
    } catch (e) {
      console.warn('Storage quota error', e);
    }
  }, [shoppingList]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VIEW_MODE, viewMode);
    } catch (e) {
      // ignore
    }
  }, [viewMode]);

  // Recipe Handlers
  const handleSaveRecipe = (recipeToSave: Recipe) => {
    if (!canEdit) return;
    const prevRecipes = recipesRef.current;
    const existsIndex = prevRecipes.findIndex((r) => r.id === recipeToSave.id);
    const nextRecipes =
      existsIndex >= 0
        ? prevRecipes.map((r, i) => (i === existsIndex ? recipeToSave : r))
        : [recipeToSave, ...prevRecipes];

    recipesRef.current = nextRecipes;
    setRecipes(nextRecipes);

    if (selectedRecipe && selectedRecipe.id === recipeToSave.id) {
      setSelectedRecipe(recipeToSave);
    }

    // Ensure any new groups exist in the groups list
    let nextGroups = groupsRef.current;
    const missingGroups: RecipeGroup[] = [];
    recipeToSave.groups.forEach((grpName) => {
      const cleanName = grpName.trim();
      if (
        cleanName &&
        !nextGroups.some((g) => g.name.toLowerCase() === cleanName.toLowerCase()) &&
        !missingGroups.some((g) => g.name.toLowerCase() === cleanName.toLowerCase())
      ) {
        missingGroups.push({
          id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          icon: '🍲',
          description: '',
        });
      }
    });
    if (missingGroups.length > 0) {
      nextGroups = [...nextGroups, ...missingGroups];
      groupsRef.current = nextGroups;
      setGroups(nextGroups);
    }

    scheduleGitHubSave(
      nextRecipes,
      nextGroups,
      shoppingRef.current,
      existsIndex >= 0
        ? `Aktualizacja przepisu: ${recipeToSave.title}`
        : `Dodano przepis: ${recipeToSave.title}`
    );

    // Workflow: Immediately compile upon upload/save
    if (autoCompileOnSync) {
      setTimeout(() => {
        triggerCompilation(nextRecipes, nextGroups, shoppingRef.current, 'recipe_save');
      }, 50);
    }
  };

  const requestDeleteRecipeById = (recipeId: string) => {
    if (!canEdit) return;
    const found = recipes.find((r) => r.id === recipeId);
    if (found) {
      setRecipePendingDelete(found);
    }
  };

  const confirmDeleteRecipe = () => {
    if (!canEdit || !recipePendingDelete) return;
    const targetId = recipePendingDelete.id;
    const targetTitle = recipePendingDelete.title;
    const nextRecipes = recipesRef.current.filter((r) => r.id !== targetId);
    recipesRef.current = nextRecipes;
    setRecipes(nextRecipes);

    if (selectedRecipe?.id === targetId) {
      setSelectedRecipe(null);
      setCurrentTab('recipes');
    }

    if (editingRecipe?.id === targetId) {
      setIsRecipeFormOpen(false);
      setEditingRecipe(null);
    }

    setRecipePendingDelete(null);

    scheduleGitHubSave(
      nextRecipes,
      groupsRef.current,
      shoppingRef.current,
      `Usunięto przepis: ${targetTitle}`
    );

    if (autoCompileOnSync) {
      setTimeout(() => {
        triggerCompilation(nextRecipes, groupsRef.current, shoppingRef.current, 'recipe_save');
      }, 50);
    }
  };

  const handleEditRecipe = (recipe: Recipe) => {
    if (!canEdit) return;
    setEditingRecipe(recipe);
    setIsRecipeFormOpen(true);
  };

  // Group Handlers
  const handleCreateGroup = (name: string, icon = '🍲', description = '') => {
    if (!canEdit) return;
    const cleanName = name.trim();
    if (!cleanName) return;
    const prevGroups = groupsRef.current;
    if (prevGroups.some((g) => g.name.toLowerCase() === cleanName.toLowerCase())) return;

    const newGroup: RecipeGroup = {
      id: `grp-${Date.now()}`,
      name: cleanName,
      icon,
      description,
    };
    const nextGroups = [...prevGroups, newGroup];
    groupsRef.current = nextGroups;
    setGroups(nextGroups);
    scheduleGitHubSave(
      recipesRef.current,
      nextGroups,
      shoppingRef.current,
      `Dodano grupę: ${cleanName}`
    );
  };

  const handleUpdateGroup = (
    groupId: string,
    updates: { name: string; icon?: string; description?: string }
  ) => {
    if (!canEdit) return;
    const cleanName = updates.name.trim();
    if (!cleanName) return;

    const prevGroups = groupsRef.current;
    const existing = prevGroups.find((g) => g.id === groupId);
    if (!existing) return;

    const duplicate = prevGroups.some(
      (g) => g.id !== groupId && g.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) return;

    const oldName = existing.name;
    const nextGroups = prevGroups.map((g) =>
      g.id === groupId
        ? {
            ...g,
            name: cleanName,
            icon: updates.icon ?? g.icon,
            description: updates.description ?? g.description,
          }
        : g
    );
    groupsRef.current = nextGroups;
    setGroups(nextGroups);

    let nextRecipes = recipesRef.current;
    if (oldName !== cleanName) {
      nextRecipes = nextRecipes.map((r) => {
        if (!r.groups.includes(oldName)) return r;
        const mapped = r.groups.map((grp) => (grp === oldName ? cleanName : grp));
        return { ...r, groups: Array.from(new Set(mapped)) };
      });
      recipesRef.current = nextRecipes;
      setRecipes(nextRecipes);

      setSelectedRecipe((prev) => {
        if (!prev || !prev.groups.includes(oldName)) return prev;
        const mapped = prev.groups.map((grp) => (grp === oldName ? cleanName : grp));
        return { ...prev, groups: Array.from(new Set(mapped)) };
      });

      if (selectedGroup === oldName) {
        setSelectedGroup(cleanName);
      }
    }

    scheduleGitHubSave(
      nextRecipes,
      nextGroups,
      shoppingRef.current,
      `Zmieniono grupę: ${oldName} -> ${cleanName}`
    );

    showQuickMoveToast(`Zaktualizowano grupę „${cleanName}”`);
  };

  const handleDeleteGroup = (groupId: string, groupName: string) => {
    if (!canEdit) return;
    const nextGroups = groupsRef.current.filter((g) => g.id !== groupId);
    const nextRecipes = recipesRef.current.map((r) => ({
      ...r,
      groups: r.groups.filter((g) => g !== groupName),
    }));
    groupsRef.current = nextGroups;
    recipesRef.current = nextRecipes;
    setGroups(nextGroups);
    setRecipes(nextRecipes);
    if (selectedGroup === groupName) {
      setSelectedGroup('all');
    }
    scheduleGitHubSave(
      nextRecipes,
      nextGroups,
      shoppingRef.current,
      `Usunięto grupę: ${groupName}`
    );
  };

  const handleReorderGroups = (fromGroupId: string, toGroupId: string) => {
    if (!canEdit || fromGroupId === toGroupId) return;
    const prev = groupsRef.current;
    const fromIndex = prev.findIndex((g) => g.id === fromGroupId);
    const toIndex = prev.findIndex((g) => g.id === toGroupId);
    if (fromIndex < 0 || toIndex < 0) return;
    const updated = [...prev];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    groupsRef.current = updated;
    setGroups(updated);
    scheduleGitHubSave(
      recipesRef.current,
      updated,
      shoppingRef.current,
      'Zmiana kolejności grup'
    );
  };

  const handleMoveGroup = (groupId: string, direction: 'up' | 'down') => {
    if (!canEdit) return;
    const prev = groupsRef.current;
    const idx = prev.findIndex((g) => g.id === groupId);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= prev.length) return;
    const updated = [...prev];
    const [moved] = updated.splice(idx, 1);
    updated.splice(targetIdx, 0, moved);
    groupsRef.current = updated;
    setGroups(updated);
    scheduleGitHubSave(
      recipesRef.current,
      updated,
      shoppingRef.current,
      'Zmiana kolejności grup'
    );
  };

  const handleReorderRecipes = (fromRecipeId: string, toRecipeId: string) => {
    if (!canEdit || fromRecipeId === toRecipeId) return;
    const prev = recipesRef.current;
    const fromIndex = prev.findIndex((r) => r.id === fromRecipeId);
    const toIndex = prev.findIndex((r) => r.id === toRecipeId);
    if (fromIndex < 0 || toIndex < 0) return;
    const updated = [...prev];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    recipesRef.current = updated;
    setRecipes(updated);
    scheduleGitHubSave(
      updated,
      groupsRef.current,
      shoppingRef.current,
      'Zmiana kolejności przepisów'
    );
  };

  const handleMoveRecipe = (
    recipeId: string,
    direction: 'up' | 'down' | 'prev' | 'next',
    visibleList?: Recipe[]
  ) => {
    if (!canEdit) return;
    const offset = direction === 'up' || direction === 'prev' ? -1 : 1;
    const list = visibleList && visibleList.length > 0 ? visibleList : recipesRef.current;
    const currentIdx = list.findIndex((r) => r.id === recipeId);
    if (currentIdx < 0) return;
    const targetIdx = currentIdx + offset;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const targetRecipeId = list[targetIdx].id;
    handleReorderRecipes(recipeId, targetRecipeId);
  };

  const handleDropRecipeOnGroup = (recipeId: string, targetGroupName: string) => {
    if (!canEdit) return;
    const targetRecipe = recipesRef.current.find((r) => r.id === recipeId);
    if (!targetRecipe) return;

    const isFilteredMove =
      selectedGroup !== 'all' && selectedGroup !== targetGroupName;

    const nextRecipes = recipesRef.current.map((r) => {
      if (r.id !== recipeId) return r;
      let nextGroups = r.groups.includes(targetGroupName)
        ? [...r.groups]
        : [...r.groups, targetGroupName];
      if (isFilteredMove) {
        nextGroups = nextGroups.filter((g) => g !== selectedGroup);
      }
      return { ...r, groups: nextGroups };
    });
    recipesRef.current = nextRecipes;
    setRecipes(nextRecipes);

    if (selectedRecipe?.id === recipeId) {
      setSelectedRecipe((prev) => {
        if (!prev) return prev;
        let nextGroups = prev.groups.includes(targetGroupName)
          ? [...prev.groups]
          : [...prev.groups, targetGroupName];
        if (isFilteredMove) {
          nextGroups = nextGroups.filter((g) => g !== selectedGroup);
        }
        return { ...prev, groups: nextGroups };
      });
    }

    scheduleGitHubSave(
      nextRecipes,
      groupsRef.current,
      shoppingRef.current,
      `Przeniesiono przepis „${targetRecipe.title}” do grupy „${targetGroupName}”`
    );

    showQuickMoveToast(
      isFilteredMove
        ? `Przeniesiono „${targetRecipe.title}” do grupy „${targetGroupName}”`
        : `Dodano „${targetRecipe.title}” do grupy „${targetGroupName}”`
    );
  };

  // Shopping List Handlers
  const handleAddIngredientsToShopping = (
    recipe: Recipe,
    ingredientsToAdd: Ingredient[]
  ) => {
    const newItems: ShoppingItem[] = ingredientsToAdd.map((ing) => ({
      id: `shop-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      name: ing.name,
      amount: ing.amount || '',
      unit: ing.unit || '',
      checked: false,
      category: ing.section || 'Ogólne',
      createdAt: new Date().toISOString(),
    }));

    setShoppingList((prev) => [...newItems, ...prev]);
  };

  const handleToggleShoppingItem = (id: string) => {
    setShoppingList((prev) =>
      prev.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it))
    );
  };

  const handleDeleteShoppingItem = (id: string) => {
    setShoppingList((prev) => prev.filter((it) => it.id !== id));
  };

  const handleAddManualShoppingItem = (
    name: string,
    amount: string,
    unit: string,
    recipeTitle?: string
  ) => {
    const newItem: ShoppingItem = {
      id: `shop-${Date.now()}`,
      recipeTitle: recipeTitle || 'Własne zakupy',
      name,
      amount,
      unit,
      checked: false,
      createdAt: new Date().toISOString(),
    };
    setShoppingList((prev) => [newItem, ...prev]);
  };

  const handleClearCompletedShopping = () => {
    setShoppingList((prev) => prev.filter((it) => !it.checked));
  };

  const handleClearAllShopping = () => {
    setShoppingList([]);
  };

  // Export / Print Handlers
  const handleOpenPrintA4 = (recipe: Recipe) => {
    setRecipeForPrint(recipe);
    setIsPrintA4Open(true);
  };

  const handleExportWord = async (recipe: Recipe) => {
    try {
      await exportRecipeToDocx(recipe);
    } catch (err) {
      showQuickMoveToast('Błąd eksportu Word: ' + (err as Error).message);
    }
  };

  const handleExportJsonSingle = async (recipe: Recipe) => {
    await exportSingleRecipeToJson(recipe);
    showQuickMoveToast(`Zapisano przepis „${recipe.title}” do JSON ze zdjęciem`);
  };

  const handleImportJsonSuccess = (data: {
    recipes: Recipe[];
    groups: RecipeGroup[];
    shoppingList?: ShoppingItem[];
    mode: 'merge' | 'replace';
  }) => {
    if (!canEdit) {
      showQuickMoveToast('Import jest dostępny tylko dla zalogowanego właściciela bazy.');
      return;
    }

    let finalRecipes: Recipe[] = [];
    let finalGroups: RecipeGroup[] = [];
    let finalShopping: ShoppingItem[] = [];

    if (data.mode === 'replace') {
      finalRecipes = data.recipes;
      finalGroups = data.groups?.length ? data.groups : groupsRef.current;
      finalShopping = data.shoppingList?.length ? data.shoppingList : shoppingRef.current;
      recipesRef.current = finalRecipes;
      setRecipes(finalRecipes);
      if (data.groups?.length) {
        groupsRef.current = finalGroups;
        setGroups(finalGroups);
      }
      if (data.shoppingList?.length) {
        shoppingRef.current = finalShopping;
        setShoppingList(finalShopping);
      }
    } else {
      // Merge unique by title or ID
      const existingIds = new Set(recipesRef.current.map((r) => r.id));
      const toAdd = data.recipes.filter((r) => !existingIds.has(r.id));
      finalRecipes = [...toAdd, ...recipesRef.current];
      recipesRef.current = finalRecipes;
      setRecipes(finalRecipes);

      if (data.groups?.length) {
        const existingNames = new Set(groupsRef.current.map((g) => g.name.toLowerCase()));
        const toAddGroups = data.groups.filter((g) => !existingNames.has(g.name.toLowerCase()));
        finalGroups = [...groupsRef.current, ...toAddGroups];
        groupsRef.current = finalGroups;
        setGroups(finalGroups);
      } else {
        finalGroups = groupsRef.current;
      }

      if (data.shoppingList?.length) {
        finalShopping = [...data.shoppingList, ...shoppingRef.current];
        shoppingRef.current = finalShopping;
        setShoppingList(finalShopping);
      } else {
        finalShopping = shoppingRef.current;
      }
    }

    scheduleGitHubSave(
      finalRecipes,
      finalGroups,
      finalShopping,
      data.mode === 'replace'
        ? `Import (zastąpienie) bazy przepisów: ${finalRecipes.length}`
        : `Import (połączenie) przepisów: ${finalRecipes.length}`
    );

    // Workflow: Immediately compile upon upload/sync
    if (autoCompileOnSync) {
      setTimeout(() => {
        triggerCompilation(finalRecipes, finalGroups, finalShopping, 'upload_json');
      }, 60);
    }
  };

  // Filter recipes for main feed
  const filteredRecipes = recipes.filter((rec) => {
    const matchesGroup =
      selectedGroup === 'all' || rec.groups.includes(selectedGroup);
    const matchesSearch =
      !searchQuery ||
      rec.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      rec.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      rec.ingredients.some((i) =>
        i.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    return matchesGroup && matchesSearch;
  });

  const pendingShoppingCount = shoppingList.filter((i) => !i.checked).length;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col font-sans">
      
      {/* Top Navbar */}
      <Header
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          if (tab === 'recipes') {
            setSelectedRecipe(null);
          }
        }}
        viewMode={viewMode}
        onToggleViewMode={() =>
          setViewMode((m) => (m === 'desktop' ? 'mobile-simulator' : 'desktop'))
        }
        shoppingCount={pendingShoppingCount}
        onOpenNewRecipe={() => {
          setEditingRecipe(null);
          setIsRecipeFormOpen(true);
        }}
        onOpenJsonSync={() => setIsJsonSyncOpen(true)}
        onOpenGroups={() => setIsGroupsModalOpen(true)}
        onOpenCompilationWorkflow={() => setIsCompilationModalOpen(true)}
        compilationStatus={compilationReport?.status || 'success'}
        isCompiling={isCompiling}
        canEdit={canEdit}
        githubDbConfigured={isGitHubDbActive}
        githubIsOwner={Boolean(githubStatus?.isOwner)}
        githubSyncing={githubSyncing}
        onOpenGitHubDb={() => setIsGitHubModalOpen(true)}
      />

      {/* Always-visible GitHub Save & Storage Status Bar */}
      {!isGitHubDbActive ? (
        <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                <strong>Zapis tylko lokalny (ta przeglądarka):</strong>{' '}
                {recipes.length} przepisów nie jest jeszcze zapisanych na GitHubie — na innym urządzeniu nie będą widoczne.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsGitHubModalOpen(true)}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0 transition-colors"
            >
              Połącz i sprawdź GitHub
            </button>
          </div>
        </div>
      ) : githubLastError ? (
        <div className="no-print bg-red-50 border-b border-red-200 text-red-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="break-words">
                <strong>Problem z plikiem na GitHub:</strong> {githubLastError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsGitHubModalOpen(true)}
              className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 transition-colors"
            >
              {githubStatus?.isOwner ? 'Otwórz bazę GitHub' : 'Zaloguj się przez GitHub'}
            </button>
          </div>
        </div>
      ) : (
        <div className="no-print bg-emerald-50/90 border-b border-emerald-200/80 text-emerald-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              {githubSyncing ? (
                <RefreshCw className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
              ) : githubStatus?.isOwner ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              )}
              <span className="min-w-0 break-all">
                {githubSyncing ? (
                  <strong>Zapisywanie / sprawdzanie pliku na GitHub…</strong>
                ) : (
                  <>
                    <strong>{githubStatus?.isOwner ? 'Zapisano na GitHub:' : 'Tryb tylko do odczytu z GitHub:'}</strong>{' '}
                    <span className="font-mono text-[11px]">
                      {githubStatus?.dbConfig?.owner}/{githubStatus?.dbConfig?.repo}/{githubStatus?.dbConfig?.path}
                    </span>
                    {githubLastSavedCount !== null && (
                      <span> ({githubLastSavedCount} przepisów)</span>
                    )}
                    {githubLastSavedAt && (
                      <span className="text-emerald-800/80">
                        {' '}· {new Date(githubLastSavedAt).toLocaleString('pl-PL')}
                      </span>
                    )}
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {(githubLastFileUrl || githubStatus?.dbConfig?.fileUrl) && (
                <a
                  href={githubLastFileUrl || githubStatus?.dbConfig?.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 font-semibold transition-colors"
                >
                  Otwórz plik
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {githubLastCommitUrl && (
                <a
                  href={githubLastCommitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium transition-colors"
                >
                  Commit
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {githubStatus?.isOwner ? (
                <button
                  type="button"
                  disabled={githubSyncing}
                  onClick={() =>
                    void queueGitHubSave(
                      recipesRef.current,
                      groupsRef.current,
                      shoppingRef.current,
                      'Ręczny zapis bazy przepisów'
                    ).catch(() => {})
                  }
                  className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold transition-colors"
                >
                  Zapisz teraz
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsGitHubModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors"
                >
                  Zaloguj się przez GitHub
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 no-print">
        {viewMode === 'mobile-simulator' ? (
          /* Mobile View Simulator Mode */
          <MobileSimulator
            recipes={recipes}
            groups={groups}
            shoppingList={shoppingList}
            selectedGroup={selectedGroup}
            onSelectGroup={setSelectedGroup}
            onExitMobileSimulator={() => setViewMode('desktop')}
            onOpenNewRecipe={() => {
              setEditingRecipe(null);
              setIsRecipeFormOpen(true);
            }}
            onOpenJsonSync={() => setIsJsonSyncOpen(true)}
            onOpenGroups={() => {
              setInitialEditGroupId(null);
              setIsGroupsModalOpen(true);
            }}
            onSelectRecipe={(rec) => {
              setSelectedRecipe(rec);
              setCurrentTab('recipe-detail');
            }}
            onToggleShoppingItem={handleToggleShoppingItem}
            onDeleteShoppingItem={handleDeleteShoppingItem}
            onAddShoppingItem={handleAddManualShoppingItem}
            onClearCompletedShopping={handleClearCompletedShopping}
            onPrintA4={handleOpenPrintA4}
            onExportWord={handleExportWord}
            onExportJson={handleExportJsonSingle}
            onEditRecipe={handleEditRecipe}
            onDeleteRecipe={(rec) => setRecipePendingDelete(rec)}
            onMoveRecipe={(id, dir, visible) => handleMoveRecipe(id, dir, visible)}
            onMoveGroup={handleMoveGroup}
            onEditGroup={(grp) => {
              setInitialEditGroupId(grp.id);
              setIsGroupsModalOpen(true);
            }}
            onAddIngredientsToShopping={handleAddIngredientsToShopping}
            canEdit={canEdit}
            onOpenGitHubDb={() => setIsGitHubModalOpen(true)}
          />
        ) : currentTab === 'shopping' ? (
          /* Shopping List Tab */
          <ShoppingList
            items={shoppingList}
            onToggleItem={handleToggleShoppingItem}
            onDeleteItem={handleDeleteShoppingItem}
            onAddItem={handleAddManualShoppingItem}
            onClearCompleted={handleClearCompletedShopping}
            onClearAll={handleClearAllShopping}
          />
        ) : selectedRecipe ? (
          /* Single Recipe Detail View */
          <div className="py-6">
            <RecipeDetail
              recipe={selectedRecipe}
              onBack={() => {
                setSelectedRecipe(null);
                setCurrentTab('recipes');
              }}
              onEdit={handleEditRecipe}
              onDelete={(rec) => setRecipePendingDelete(rec)}
              onPrintA4={handleOpenPrintA4}
              onExportWord={handleExportWord}
              onExportJson={handleExportJsonSingle}
              onAddIngredientsToShopping={handleAddIngredientsToShopping}
              canEdit={canEdit}
            />
          </div>
        ) : (
          /* Standard Recipes Catalog View */
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            
            {/* Hero Banner / Inspiring Header */}
            <div className="mb-8 p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white relative overflow-hidden shadow-lg border border-stone-800">
              <div className="relative z-10 max-w-2xl">
                <span className="text-amber-400 text-xs font-bold tracking-widest uppercase mb-2 block">
                  Kolekcje & Przepisy
                </span>
                <h1 className="font-serif-culinary text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                  Twoja domowa książka kucharska
                </h1>
                <p className="text-stone-300 text-xs sm:text-sm mt-2.5 leading-relaxed">
                  Zarządzaj przepisami, twórz własne grupy (np. Wigilia), generuj listy zakupów, drukuj w formacie A4 oraz zapisuj w Word i lekkich plikach JSON.
                </p>

                {/* Quick Action Badges */}
                <div className="flex items-center gap-3 mt-6 flex-wrap">
                  {canEdit ? (
                    <button
                      onClick={() => {
                        setEditingRecipe(null);
                        setIsRecipeFormOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-xs shadow-md transition-colors"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      Dodaj nowy przepis
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsGitHubModalOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 font-semibold text-xs transition-colors"
                    >
                      <Lock className="w-4 h-4" />
                      Zaloguj się, aby edytować
                    </button>
                  )}

                  <button
                    onClick={() => setIsGroupsModalOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-xs border border-stone-700 transition-colors"
                  >
                    <FolderHeart className="w-4 h-4 text-amber-400" />
                    {canEdit ? `Zarządzaj grupami (${groups.length})` : `Grupy (${groups.length})`}
                  </button>

                  <button
                    onClick={() => setIsGitHubModalOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-xs border border-stone-700 transition-colors"
                  >
                    <Database className="w-4 h-4 text-emerald-400" />
                    {isGitHubDbActive ? 'Baza GitHub (aktywna)' : 'Połącz bazę GitHub'}
                  </button>

                  <button
                    onClick={() => setIsJsonSyncOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-xs border border-stone-700 transition-colors"
                  >
                    <FileJson className="w-4 h-4 text-sky-400" />
                    Zapisz / Otwórz JSON
                  </button>
                </div>
              </div>

              {/* Background ambient decorative motif */}
              <div className="absolute right-0 bottom-0 translate-x-10 translate-y-10 text-stone-800/30 text-9xl font-serif pointer-events-none select-none hidden lg:block">
                🍽️
              </div>
            </div>

            {/* Search and Group Filter Controls */}
            <div className="mb-8 space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Search Bar */}
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Szukaj po nazwie, opisie lub składnikach (np. borowiki, mak)..."
                    className="w-full text-xs sm:text-sm pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 shadow-xs"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-2.5 text-xs text-stone-400 hover:text-stone-700"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Filter info */}
                <div className="flex items-center gap-3 text-xs text-stone-500 justify-end flex-wrap">
                  {canEdit && (
                    <span className="text-[11px] text-stone-400 hidden sm:inline">
                      Przeciągnij karty lub grupy albo użyj strzałek, aby zmienić kolejność
                    </span>
                  )}
                  <span className="font-medium">
                    Znaleziono: <strong className="text-stone-900">{filteredRecipes.length}</strong> {filteredRecipes.length === 1 ? 'przepis' : 'przepisów'}
                  </span>
                </div>
              </div>

              {/* Functional Interactive Filter Controls: Groups (Frontend Design: clean segmented tabs) */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <button
                  onClick={() => setSelectedGroup('all')}
                  className={`px-3.5 py-1.5 rounded-xl font-medium transition-all shrink-0 whitespace-nowrap ${
                    selectedGroup === 'all'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-stone-600 border border-stone-200 hover:border-stone-300'
                  }`}
                >
                  Wszystkie ({recipes.length})
                </button>

                {groups.map((group) => {
                  const count = recipes.filter((r) => r.groups.includes(group.name)).length;
                  const isSelected = selectedGroup === group.name;
                  const isDraggingThisGroup = draggedGroupId === group.id;
                  const isGroupDropTarget = dragOverGroupId === group.id;

                  return (
                    <button
                      key={group.id}
                      draggable={canEdit}
                      onDragStart={(e) => {
                        if (!canEdit) return;
                        setDraggedGroupId(group.id);
                        setDraggedRecipeId(null);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `group:${group.id}`);
                      }}
                      onDragOver={(e) => {
                        if (!canEdit) return;
                        if (draggedGroupId || draggedRecipeId) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverGroupId !== group.id) {
                            setDragOverGroupId(group.id);
                          }
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverGroupId === group.id) {
                          setDragOverGroupId(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!canEdit) return;
                        e.preventDefault();
                        if (draggedGroupId && draggedGroupId !== group.id) {
                          handleReorderGroups(draggedGroupId, group.id);
                        } else if (draggedRecipeId) {
                          handleDropRecipeOnGroup(draggedRecipeId, group.name);
                        }
                        setDraggedGroupId(null);
                        setDraggedRecipeId(null);
                        setDragOverGroupId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedGroupId(null);
                        setDragOverGroupId(null);
                      }}
                      onClick={() => setSelectedGroup(group.name)}
                      title={
                        canEdit
                          ? 'Kliknij, aby filtrować. Przeciągnij grupę, aby zmienić kolejność, lub upuść tu przepis.'
                          : 'Kliknij, aby filtrować przepisy'
                      }
                      className={`group/tab px-3 py-1.5 rounded-xl font-medium transition-all shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                        isDraggingThisGroup
                          ? 'opacity-45 scale-95'
                          : isGroupDropTarget && draggedRecipeId
                          ? 'bg-emerald-50 text-emerald-900 border border-emerald-500 ring-2 ring-emerald-500/40'
                          : isGroupDropTarget && draggedGroupId !== group.id
                          ? 'ring-2 ring-amber-500 border border-amber-500'
                          : isSelected
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-white text-stone-600 border border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      {canEdit && (
                        <GripVertical
                          className={`w-3 h-3 cursor-grab active:cursor-grabbing shrink-0 ${
                            isSelected ? 'text-amber-200' : 'text-stone-300 group-hover/tab:text-stone-500'
                          }`}
                        />
                      )}
                      <span>{group.icon || '📁'}</span>
                      <span>{group.name}</span>
                      <span className={`text-[10px] tabular-nums ${isSelected ? 'text-amber-100' : 'text-stone-400'}`}>
                        ({count})
                      </span>
                    </button>
                  );
                })}

                {canEdit && selectedGroup !== 'all' && (() => {
                  const activeIdx = groups.findIndex((g) => g.name === selectedGroup);
                  const activeGroup = activeIdx >= 0 ? groups[activeIdx] : null;
                  if (!activeGroup) return null;
                  return (
                    <div className="flex items-center gap-0.5 bg-white border border-stone-200 rounded-xl p-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveGroup(activeGroup.id, 'up')}
                        disabled={activeIdx === 0}
                        className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        title={`Przesuń grupę „${activeGroup.name}” w lewo`}
                        aria-label="Przesuń wybraną grupę w lewo"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveGroup(activeGroup.id, 'down')}
                        disabled={activeIdx === groups.length - 1}
                        className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        title={`Przesuń grupę „${activeGroup.name}” w prawo`}
                        aria-label="Przesuń wybraną grupę w prawo"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <div className="w-px h-3.5 bg-stone-200 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => {
                          setInitialEditGroupId(activeGroup.id);
                          setIsGroupsModalOpen(true);
                        }}
                        className="p-1 rounded-lg text-stone-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                        title={`Edytuj nazwę grupy „${activeGroup.name}”`}
                        aria-label="Edytuj wybraną grupę"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })()}

                {canEdit && (
                  <button
                    onClick={() => {
                      setInitialEditGroupId(null);
                      setIsGroupsModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-amber-700 hover:bg-amber-50 font-semibold transition-colors shrink-0 whitespace-nowrap flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nowa grupa
                  </button>
                )}
              </div>
            </div>

            {/* Recipes Grid */}
            {filteredRecipes.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-3xl border border-stone-200 p-8 shadow-xs">
                <ChefHat className="w-12 h-12 text-stone-300 mx-auto mb-3 stroke-1" />
                <h3 className="text-base font-bold text-stone-800">
                  Nie znaleziono przepisów
                </h3>
                <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
                  {searchQuery
                    ? `Brak wyników dla zapytania „${searchQuery}”. Spróbuj zmienić słowo kluczowe.`
                    : `W grupie „${selectedGroup}” nie ma jeszcze żadnych przepisów.`}
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  {selectedGroup !== 'all' && (
                    <button
                      onClick={() => setSelectedGroup('all')}
                      className="px-3 py-1.5 text-xs text-amber-700 bg-amber-50 rounded-lg hover:bg-amber-100"
                    >
                      Pokaż wszystkie przepisy
                    </button>
                  )}
                  {canEdit && (
                    <button
                      onClick={() => {
                        setEditingRecipe(null);
                        setIsRecipeFormOpen(true);
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800"
                    >
                      Dodaj przepis do tej grupy
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredRecipes.map((recipe, idx) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    onSelect={(rec) => {
                      setSelectedRecipe(rec);
                      setCurrentTab('recipe-detail');
                    }}
                    onEdit={handleEditRecipe}
                    onDelete={requestDeleteRecipeById}
                    onPrintA4={handleOpenPrintA4}
                    onExportWord={handleExportWord}
                    onAddAllToShopping={(rec) => handleAddIngredientsToShopping(rec, rec.ingredients)}
                    canEdit={canEdit}
                    canMovePrev={canEdit && idx > 0}
                    canMoveNext={canEdit && idx < filteredRecipes.length - 1}
                    onMovePrev={() => handleMoveRecipe(recipe.id, 'prev', filteredRecipes)}
                    onMoveNext={() => handleMoveRecipe(recipe.id, 'next', filteredRecipes)}
                    isDragging={canEdit && draggedRecipeId === recipe.id}
                    isDragOver={canEdit && dragOverRecipeId === recipe.id && draggedRecipeId !== recipe.id}
                    onDragStart={
                      canEdit
                        ? (e) => {
                            setDraggedRecipeId(recipe.id);
                            setDraggedGroupId(null);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', `recipe:${recipe.id}`);
                          }
                        : undefined
                    }
                    onDragOver={
                      canEdit
                        ? (e) => {
                            if (!draggedRecipeId) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverRecipeId !== recipe.id) {
                              setDragOverRecipeId(recipe.id);
                            }
                          }
                        : undefined
                    }
                    onDragLeave={
                      canEdit
                        ? () => {
                            if (dragOverRecipeId === recipe.id) {
                              setDragOverRecipeId(null);
                            }
                          }
                        : undefined
                    }
                    onDrop={
                      canEdit
                        ? (e) => {
                            e.preventDefault();
                            if (draggedRecipeId && draggedRecipeId !== recipe.id) {
                              handleReorderRecipes(draggedRecipeId, recipe.id);
                            }
                            setDraggedRecipeId(null);
                            setDragOverRecipeId(null);
                          }
                        : undefined
                    }
                    onDragEnd={
                      canEdit
                        ? () => {
                            setDraggedRecipeId(null);
                            setDragOverRecipeId(null);
                            setDragOverGroupId(null);
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}

          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="no-print mt-auto border-t border-stone-200 bg-white py-6 text-stone-500 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-serif-culinary font-bold text-stone-900">
              Cookmate PL
            </span>
            <span>·</span>
            <span>Książka Przepisów & Lista Zakupów</span>
          </div>

          <div className="flex items-center gap-4 text-stone-500">
            <span>Druk format A4</span>
            <span>·</span>
            <span>Zapis Word (.docx)</span>
            <span>·</span>
            <span>Pliki JSON</span>
            <span>·</span>
            <span>Tryb mobilny</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <RecipeFormModal
        key={editingRecipe ? `edit-${editingRecipe.id}` : isRecipeFormOpen ? 'new-open' : 'new-closed'}
        isOpen={isRecipeFormOpen}
        recipe={editingRecipe}
        groups={groups}
        onClose={() => {
          setIsRecipeFormOpen(false);
          setEditingRecipe(null);
        }}
        onSave={handleSaveRecipe}
        onDelete={(rec) => setRecipePendingDelete(rec)}
        onCreateGroup={handleCreateGroup}
      />

      <A4PrintModal
        isOpen={isPrintA4Open}
        recipe={recipeForPrint}
        onClose={() => {
          setIsPrintA4Open(false);
          setRecipeForPrint(null);
        }}
      />

      <JsonSyncModal
        isOpen={isJsonSyncOpen}
        recipes={recipes}
        groups={groups}
        shoppingList={shoppingList}
        onClose={() => setIsJsonSyncOpen(false)}
        onImportSuccess={handleImportJsonSuccess}
      />

      <GroupManager
        isOpen={isGroupsModalOpen}
        groups={groups}
        recipes={recipes}
        initialEditGroupId={initialEditGroupId}
        onClose={() => {
          setIsGroupsModalOpen(false);
          setInitialEditGroupId(null);
        }}
        onCreateGroup={handleCreateGroup}
        onUpdateGroup={handleUpdateGroup}
        onDeleteGroup={handleDeleteGroup}
        onMoveGroup={handleMoveGroup}
        onReorderGroups={handleReorderGroups}
        onSelectGroupFilter={(grpName) => {
          setSelectedGroup(grpName);
          setCurrentTab('recipes');
          setSelectedRecipe(null);
        }}
        canEdit={canEdit}
      />

      <GitHubDbModal
        isOpen={isGitHubModalOpen}
        onClose={() => setIsGitHubModalOpen(false)}
        status={githubStatus}
        isSyncing={githubSyncing}
        lastSavedAt={githubLastSavedAt}
        lastCommitUrl={githubLastCommitUrl}
        lastFileUrl={githubLastFileUrl}
        lastSavedCount={githubLastSavedCount}
        lastFileSizeBytes={githubLastFileSizeBytes}
        lastError={githubLastError}
        autoSyncEnabled={githubAutoSync}
        onToggleAutoSync={setGithubAutoSync}
        recipes={recipes}
        groups={groups}
        shoppingList={shoppingList}
        onRefreshStatus={refreshGitHubStatus}
        onPullFromGitHub={() => pullFromGitHub(true)}
        onPushToGitHub={(msg) =>
          queueGitHubSave(
            recipesRef.current,
            groupsRef.current,
            shoppingRef.current,
            msg || 'Zapis bazy przepisów'
          )
        }
        onRepoInitialized={async (info) => {
          githubShaRef.current = info.sha;
          setGithubLastSavedAt(info.savedAt);
          setGithubLastCommitUrl(info.commitUrl);
          if (info.fileUrl) setGithubLastFileUrl(info.fileUrl);
          if (typeof info.recipesCount === 'number') setGithubLastSavedCount(info.recipesCount);
          if (typeof info.sizeBytes === 'number') setGithubLastFileSizeBytes(info.sizeBytes);
          setGithubLastError(null);
        }}
      />

      <CompilationWorkflowModal
        isOpen={isCompilationModalOpen}
        onClose={() => setIsCompilationModalOpen(false)}
        report={compilationReport}
        isRunning={isCompiling}
        onRunCompilation={() => triggerCompilation(recipes, groups, shoppingList, 'manual')}
        autoCompileOnSync={autoCompileOnSync}
        onToggleAutoCompile={setAutoCompileOnSync}
      />

      {/* Floating Quick Move Toast */}
      {moveToast && (
        <div className="no-print fixed bottom-6 right-6 z-50 bg-stone-900/95 backdrop-blur-md text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2.5 border border-stone-700/80 text-xs animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{moveToast}</span>
        </div>
      )}

      {/* Floating Compilation Toast Notification */}
      {compilationToast && (
        <div className="no-print fixed bottom-6 left-6 z-50 bg-stone-900/95 backdrop-blur-md text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 border border-stone-700/80 text-xs animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-white">Workflow Kompilacji</p>
            <p className="text-[11px] text-stone-300">{compilationToast}</p>
          </div>
        </div>
      )}

      {/* In-App Delete Recipe Confirmation Modal */}
      {recipePendingDelete && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-recipe-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden">
            <div className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3
                    id="delete-recipe-title"
                    className="text-base font-bold text-stone-900"
                  >
                    Usunąć przepis?
                  </h3>
                  <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                    Czy na pewno chcesz trwale usunąć przepis{' '}
                    <strong className="text-stone-900">
                      „{recipePendingDelete.title}”
                    </strong>
                    ? Tej operacji nie można cofnąć.
                  </p>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-stone-50 border-t border-stone-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRecipePendingDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-700 bg-white border border-stone-200 hover:bg-stone-100 transition-colors"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={confirmDeleteRecipe}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Usuń przepis
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
