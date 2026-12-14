import React, { useState, useEffect } from 'react';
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

const STORAGE_KEYS = {
  RECIPES: 'cookmate_recipes_v1',
  GROUPS: 'cookmate_groups_v1',
  SHOPPING: 'cookmate_shopping_v1',
  VIEW_MODE: 'cookmate_view_mode_v1',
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

  // Initial compilation on mount
  useEffect(() => {
    triggerCompilation(recipes, groups, shoppingList, 'manual');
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
    let nextRecipes: Recipe[] = [];
    setRecipes((prev) => {
      const existsIndex = prev.findIndex((r) => r.id === recipeToSave.id);
      if (existsIndex >= 0) {
        nextRecipes = [...prev];
        nextRecipes[existsIndex] = recipeToSave;
      } else {
        nextRecipes = [recipeToSave, ...prev];
      }
      return nextRecipes;
    });

    if (selectedRecipe && selectedRecipe.id === recipeToSave.id) {
      setSelectedRecipe(recipeToSave);
    }

    // Ensure any new groups exist in the groups list
    recipeToSave.groups.forEach((grpName) => {
      if (!groups.some((g) => g.name.toLowerCase() === grpName.toLowerCase())) {
        handleCreateGroup(grpName);
      }
    });

    // Workflow: Immediately compile upon upload/save
    if (autoCompileOnSync) {
      setTimeout(() => {
        triggerCompilation(nextRecipes.length ? nextRecipes : recipes, groups, shoppingList, 'recipe_save');
      }, 50);
    }
  };

  const requestDeleteRecipeById = (recipeId: string) => {
    const found = recipes.find((r) => r.id === recipeId);
    if (found) {
      setRecipePendingDelete(found);
    }
  };

  const confirmDeleteRecipe = () => {
    if (!recipePendingDelete) return;
    const targetId = recipePendingDelete.id;
    const nextRecipes = recipes.filter((r) => r.id !== targetId);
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

    if (autoCompileOnSync) {
      setTimeout(() => {
        triggerCompilation(nextRecipes, groups, shoppingList, 'recipe_save');
      }, 50);
    }
  };

  const handleEditRecipe = (recipe: Recipe) => {
    setEditingRecipe(recipe);
    setIsRecipeFormOpen(true);
  };

  // Group Handlers
  const handleCreateGroup = (name: string, icon = '🍲', description = '') => {
    const cleanName = name.trim();
    if (!cleanName) return;
    if (groups.some((g) => g.name.toLowerCase() === cleanName.toLowerCase())) return;

    const newGroup: RecipeGroup = {
      id: `grp-${Date.now()}`,
      name: cleanName,
      icon,
      description,
    };
    setGroups((prev) => [...prev, newGroup]);
  };

  const handleUpdateGroup = (
    groupId: string,
    updates: { name: string; icon?: string; description?: string }
  ) => {
    const cleanName = updates.name.trim();
    if (!cleanName) return;

    const existing = groups.find((g) => g.id === groupId);
    if (!existing) return;

    const duplicate = groups.some(
      (g) => g.id !== groupId && g.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) return;

    const oldName = existing.name;

    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              name: cleanName,
              icon: updates.icon ?? g.icon,
              description: updates.description ?? g.description,
            }
          : g
      )
    );

    if (oldName !== cleanName) {
      setRecipes((prev) =>
        prev.map((r) => {
          if (!r.groups.includes(oldName)) return r;
          const mapped = r.groups.map((grp) => (grp === oldName ? cleanName : grp));
          return { ...r, groups: Array.from(new Set(mapped)) };
        })
      );

      setSelectedRecipe((prev) => {
        if (!prev || !prev.groups.includes(oldName)) return prev;
        const mapped = prev.groups.map((grp) => (grp === oldName ? cleanName : grp));
        return { ...prev, groups: Array.from(new Set(mapped)) };
      });

      if (selectedGroup === oldName) {
        setSelectedGroup(cleanName);
      }
    }

    showQuickMoveToast(`Zaktualizowano grupę „${cleanName}”`);
  };

  const handleDeleteGroup = (groupId: string, groupName: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
    // Remove group reference from recipes
    setRecipes((prev) =>
      prev.map((r) => ({
        ...r,
        groups: r.groups.filter((g) => g !== groupName),
      }))
    );
    if (selectedGroup === groupName) {
      setSelectedGroup('all');
    }
  };

  const showQuickMoveToast = (message: string) => {
    setMoveToast(message);
    setTimeout(() => setMoveToast(null), 2600);
  };

  const handleReorderGroups = (fromGroupId: string, toGroupId: string) => {
    if (fromGroupId === toGroupId) return;
    setGroups((prev) => {
      const fromIndex = prev.findIndex((g) => g.id === fromGroupId);
      const toIndex = prev.findIndex((g) => g.id === toGroupId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const handleMoveGroup = (groupId: string, direction: 'up' | 'down') => {
    setGroups((prev) => {
      const idx = prev.findIndex((g) => g.id === groupId);
      if (idx < 0) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(idx, 1);
      updated.splice(targetIdx, 0, moved);
      return updated;
    });
  };

  const handleReorderRecipes = (fromRecipeId: string, toRecipeId: string) => {
    if (fromRecipeId === toRecipeId) return;
    setRecipes((prev) => {
      const fromIndex = prev.findIndex((r) => r.id === fromRecipeId);
      const toIndex = prev.findIndex((r) => r.id === toRecipeId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const handleMoveRecipe = (
    recipeId: string,
    direction: 'up' | 'down' | 'prev' | 'next',
    visibleList?: Recipe[]
  ) => {
    const offset = direction === 'up' || direction === 'prev' ? -1 : 1;
    const list = visibleList && visibleList.length > 0 ? visibleList : recipes;
    const currentIdx = list.findIndex((r) => r.id === recipeId);
    if (currentIdx < 0) return;
    const targetIdx = currentIdx + offset;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const targetRecipeId = list[targetIdx].id;
    handleReorderRecipes(recipeId, targetRecipeId);
  };

  const handleDropRecipeOnGroup = (recipeId: string, targetGroupName: string) => {
    const targetRecipe = recipes.find((r) => r.id === recipeId);
    if (!targetRecipe) return;

    const isFilteredMove =
      selectedGroup !== 'all' && selectedGroup !== targetGroupName;

    setRecipes((prev) =>
      prev.map((r) => {
        if (r.id !== recipeId) return r;
        let nextGroups = r.groups.includes(targetGroupName)
          ? [...r.groups]
          : [...r.groups, targetGroupName];
        if (isFilteredMove) {
          nextGroups = nextGroups.filter((g) => g !== selectedGroup);
        }
        return { ...r, groups: nextGroups };
      })
    );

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
      alert('Błąd podczas eksportu do pliku Word: ' + (err as Error).message);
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
    let finalRecipes: Recipe[] = [];
    let finalGroups: RecipeGroup[] = [];
    let finalShopping: ShoppingItem[] = [];

    if (data.mode === 'replace') {
      finalRecipes = data.recipes;
      finalGroups = data.groups?.length ? data.groups : groups;
      finalShopping = data.shoppingList?.length ? data.shoppingList : [];
      setRecipes(finalRecipes);
      if (data.groups?.length) setGroups(finalGroups);
      if (data.shoppingList?.length) setShoppingList(finalShopping);
    } else {
      // Merge unique by title or ID
      const existingIds = new Set(recipes.map((r) => r.id));
      const toAdd = data.recipes.filter((r) => !existingIds.has(r.id));
      finalRecipes = [...toAdd, ...recipes];
      setRecipes(finalRecipes);

      if (data.groups?.length) {
        const existingNames = new Set(groups.map((g) => g.name.toLowerCase()));
        const toAddGroups = data.groups.filter((g) => !existingNames.has(g.name.toLowerCase()));
        finalGroups = [...groups, ...toAddGroups];
        setGroups(finalGroups);
      } else {
        finalGroups = groups;
      }

      if (data.shoppingList?.length) {
        finalShopping = [...data.shoppingList, ...shoppingList];
        setShoppingList(finalShopping);
      } else {
        finalShopping = shoppingList;
      }
    }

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
      />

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

                  <button
                    onClick={() => setIsGroupsModalOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-xs border border-stone-700 transition-colors"
                  >
                    <FolderHeart className="w-4 h-4 text-amber-400" />
                    Zarządzaj grupami ({groups.length})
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
                  <span className="text-[11px] text-stone-400 hidden sm:inline">
                    Przeciągnij karty lub grupy albo użyj strzałek, aby zmienić kolejność
                  </span>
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
                      draggable
                      onDragStart={(e) => {
                        setDraggedGroupId(group.id);
                        setDraggedRecipeId(null);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `group:${group.id}`);
                      }}
                      onDragOver={(e) => {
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
                      title="Kliknij, aby filtrować. Przeciągnij grupę, aby zmienić kolejność, lub upuść tu przepis."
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
                      <GripVertical
                        className={`w-3 h-3 cursor-grab active:cursor-grabbing shrink-0 ${
                          isSelected ? 'text-amber-200' : 'text-stone-300 group-hover/tab:text-stone-500'
                        }`}
                      />
                      <span>{group.icon || '📁'}</span>
                      <span>{group.name}</span>
                      <span className={`text-[10px] tabular-nums ${isSelected ? 'text-amber-100' : 'text-stone-400'}`}>
                        ({count})
                      </span>
                    </button>
                  );
                })}

                {selectedGroup !== 'all' && (() => {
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
                  <button
                    onClick={() => {
                      setEditingRecipe(null);
                      setIsRecipeFormOpen(true);
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800"
                  >
                    Dodaj przepis do tej grupy
                  </button>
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
                    canMovePrev={idx > 0}
                    canMoveNext={idx < filteredRecipes.length - 1}
                    onMovePrev={() => handleMoveRecipe(recipe.id, 'prev', filteredRecipes)}
                    onMoveNext={() => handleMoveRecipe(recipe.id, 'next', filteredRecipes)}
                    isDragging={draggedRecipeId === recipe.id}
                    isDragOver={dragOverRecipeId === recipe.id && draggedRecipeId !== recipe.id}
                    onDragStart={(e) => {
                      setDraggedRecipeId(recipe.id);
                      setDraggedGroupId(null);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', `recipe:${recipe.id}`);
                    }}
                    onDragOver={(e) => {
                      if (!draggedRecipeId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverRecipeId !== recipe.id) {
                        setDragOverRecipeId(recipe.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverRecipeId === recipe.id) {
                        setDragOverRecipeId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedRecipeId && draggedRecipeId !== recipe.id) {
                        handleReorderRecipes(draggedRecipeId, recipe.id);
                      }
                      setDraggedRecipeId(null);
                      setDragOverRecipeId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedRecipeId(null);
                      setDragOverRecipeId(null);
                      setDragOverGroupId(null);
                    }}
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
