import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  FolderHeart,
  Tag,
  Check,
  Edit2,
  BookOpen,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Lock,
} from 'lucide-react';
import type { RecipeGroup, Recipe } from '../types/recipe';

interface GroupManagerProps {
  isOpen: boolean;
  onClose: () => void;
  groups: RecipeGroup[];
  recipes: Recipe[];
  initialEditGroupId?: string | null;
  onCreateGroup: (name: string, icon?: string, description?: string) => void;
  onUpdateGroup: (
    groupId: string,
    updates: { name: string; icon?: string; description?: string }
  ) => void;
  onDeleteGroup: (groupId: string, groupName: string) => void;
  onSelectGroupFilter: (groupName: string) => void;
  onMoveGroup: (groupId: string, direction: 'up' | 'down') => void;
  onReorderGroups: (fromGroupId: string, toGroupId: string) => void;
  canEdit?: boolean;
}

export const GroupManager: React.FC<GroupManagerProps> = ({
  isOpen,
  onClose,
  groups,
  recipes,
  initialEditGroupId,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onSelectGroupFilter,
  onMoveGroup,
  onReorderGroups,
  canEdit = true,
}) => {
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupIcon, setNewGroupIcon] = useState('🍲');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [draggedGroupId, setDraggedGroupId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('🍲');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingGroupId(null);
      setEditError(null);
      setPendingDeleteId(null);
      return;
    }
    if (initialEditGroupId) {
      const target = groups.find((g) => g.id === initialEditGroupId);
      if (target) {
        setEditingGroupId(target.id);
        setEditName(target.name);
        setEditIcon(target.icon || '📁');
        setEditDesc(target.description || '');
        setEditError(null);
      }
    }
  }, [isOpen, initialEditGroupId, groups]);

  if (!isOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    onCreateGroup(newGroupName.trim(), newGroupIcon, newGroupDesc.trim());
    setNewGroupName('');
    setNewGroupDesc('');
  };

  const startEditingGroup = (group: RecipeGroup) => {
    setPendingDeleteId(null);
    setEditingGroupId(group.id);
    setEditName(group.name);
    setEditIcon(group.icon || '📁');
    setEditDesc(group.description || '');
    setEditError(null);
  };

  const cancelEditingGroup = () => {
    setEditingGroupId(null);
    setEditError(null);
  };

  const saveEditingGroup = (groupId: string) => {
    const cleanName = editName.trim();
    if (!cleanName) {
      setEditError('Nazwa grupy nie może być pusta.');
      return;
    }
    const duplicate = groups.some(
      (g) => g.id !== groupId && g.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setEditError(`Grupa o nazwie „${cleanName}” już istnieje.`);
      return;
    }
    onUpdateGroup(groupId, {
      name: cleanName,
      icon: editIcon,
      description: editDesc.trim(),
    });
    setEditingGroupId(null);
    setEditError(null);
  };

  const getRecipeCountForGroup = (groupName: string) => {
    return recipes.filter((r) => r.groups.includes(groupName)).length;
  };

  const commonIcons = ['🎄', '⏱️', '🍰', '🍲', '🍝', '🥗', '🥩', '🐟', '🥞', '☕', '🥖', '🍷', '📁'];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
              <FolderHeart className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <h2 className="font-serif-culinary text-lg font-bold text-stone-900">
                Grupy i Kolekcje Przepisów
              </h2>
              <p className="text-[11px] text-stone-500">
                Organizuj przepisy i przesuwaj kolejność grup na pasku.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          
          {/* Create new group or read-only note */}
          {canEdit ? (
            <form onSubmit={handleCreate} className="p-4 bg-stone-50 rounded-2xl border border-stone-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800 mb-2 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-600" />
                Utwórz nową grupę
              </h3>

              <div className="space-y-3">
                <div className="flex gap-2">
                  {/* Emoji selector */}
                  <select
                    value={newGroupIcon}
                    onChange={(e) => setNewGroupIcon(e.target.value)}
                    className="w-14 text-base px-2 py-2 rounded-xl border border-stone-300 bg-white text-center cursor-pointer"
                    title="Wybierz ikonę grupy"
                  >
                    {commonIcons.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    required
                    placeholder="Nazwa grupy (np. Wigilia, Grill, Śniadania)..."
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="flex-1 text-xs sm:text-sm px-3.5 py-2 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                  />

                  <button
                    type="submit"
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shrink-0 transition-colors"
                  >
                    Dodaj
                  </button>
                </div>

                <input
                  type="text"
                  placeholder="Opcjonalny opis grupy (np. Tradycyjne dania wigilijne)..."
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  className="w-full text-xs px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>
            </form>
          ) : (
            <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200 flex items-center gap-2.5 text-xs text-stone-600">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Tryb tylko do odczytu. Zaloguj się jako właściciel przez GitHub, aby dodawać, zmieniać lub przesuwać grupy.</span>
            </div>
          )}

          {/* Existing Groups List */}
          <div>
            <div className="flex items-center justify-between mb-3 gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                Twoje grupy ({groups.length})
              </h3>
              {canEdit && (
                <span className="text-[11px] text-stone-400">
                  Przeciągnij lub użyj strzałek, aby przesunąć
                </span>
              )}
            </div>

            <div className="space-y-2">
              {groups.map((group, idx) => {
                const count = getRecipeCountForGroup(group.name);
                const isDragging = draggedGroupId === group.id;
                const isDragOver = dragOverGroupId === group.id && draggedGroupId !== group.id;
                const isEditing = editingGroupId === group.id;
                const iconOptions = commonIcons.includes(editIcon)
                  ? commonIcons
                  : [editIcon, ...commonIcons];

                return (
                  <div
                    key={group.id}
                    draggable={canEdit && !isEditing}
                    onDragStart={(e) => {
                      if (!canEdit || isEditing) return;
                      setDraggedGroupId(group.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', group.id);
                    }}
                    onDragOver={(e) => {
                      if (!canEdit || isEditing) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverGroupId !== group.id) {
                        setDragOverGroupId(group.id);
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
                        onReorderGroups(draggedGroupId, group.id);
                      }
                      setDraggedGroupId(null);
                      setDragOverGroupId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedGroupId(null);
                      setDragOverGroupId(null);
                    }}
                    className={`p-3 rounded-2xl bg-white border transition-all group ${
                      isEditing
                        ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/20'
                        : isDragging
                        ? 'opacity-45 border-amber-400 scale-[0.99]'
                        : isDragOver
                        ? 'border-amber-500 ring-2 ring-amber-500/30 bg-amber-50/40'
                        : 'border-stone-200 hover:border-amber-300'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <select
                            value={editIcon}
                            onChange={(e) => setEditIcon(e.target.value)}
                            className="w-14 text-base px-2 py-1.5 rounded-xl border border-stone-300 bg-white text-center cursor-pointer"
                            title="Ikona grupy"
                          >
                            {iconOptions.map((ic) => (
                              <option key={ic} value={ic}>
                                {ic}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            autoFocus
                            value={editName}
                            onChange={(e) => {
                              setEditName(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveEditingGroup(group.id);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelEditingGroup();
                              }
                            }}
                            placeholder="Nowa nazwa grupy..."
                            className="flex-1 text-xs sm:text-sm px-3 py-1.5 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                          />
                        </div>

                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEditingGroup(group.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelEditingGroup();
                            }
                          }}
                          placeholder="Opis grupy (opcjonalnie)..."
                          className="w-full text-xs px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />

                        {editError && (
                          <p className="text-[11px] font-medium text-red-600">
                            {editError}
                          </p>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={cancelEditingGroup}
                            className="px-3 py-1.5 text-xs font-medium text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors"
                          >
                            Anuluj
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditingGroup(group.id)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Zapisz zmiany
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          {canEdit && (
                            <span
                              className="p-1 text-stone-300 hover:text-stone-600 cursor-grab active:cursor-grabbing shrink-0"
                              title="Przeciągnij grupę, aby zmienić kolejność"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                          )}

                          <div
                            onClick={() => {
                              onSelectGroupFilter(group.name);
                              onClose();
                            }}
                            className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                          >
                            <span className="text-xl w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center shrink-0">
                              {group.icon || '📁'}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs sm:text-sm font-semibold text-stone-900 group-hover:text-amber-700 transition-colors truncate">
                                  {group.name}
                                </h4>
                                <span className="text-[11px] text-stone-500 tabular-nums shrink-0">
                                  · {count} {count === 1 ? 'przepis' : count > 1 && count < 5 ? 'przepisy' : 'przepisów'}
                                </span>
                              </div>
                              {group.description && (
                                <p className="text-[11px] text-stone-500 line-clamp-1">
                                  {group.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 ml-1">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMoveGroup(group.id, 'up')}
                                disabled={idx === 0}
                                className="p-1.5 text-stone-400 hover:text-stone-800 hover:bg-stone-100 disabled:opacity-30 disabled:pointer-events-none rounded-lg transition-colors"
                                title="Przesuń grupę w górę"
                                aria-label="Przesuń grupę w górę"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => onMoveGroup(group.id, 'down')}
                                disabled={idx === groups.length - 1}
                                className="p-1.5 text-stone-400 hover:text-stone-800 hover:bg-stone-100 disabled:opacity-30 disabled:pointer-events-none rounded-lg transition-colors"
                                title="Przesuń grupę w dół"
                                aria-label="Przesuń grupę w dół"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => startEditingGroup(group)}
                                className="p-1.5 text-stone-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                                title="Edytuj nazwę i opis grupy"
                                aria-label="Edytuj grupę"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => {
                              onSelectGroupFilter(group.name);
                              onClose();
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors ml-0.5"
                          >
                            Pokaż
                          </button>

                          {canEdit && (
                            pendingDeleteId === group.id ? (
                              <div className="flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteGroup(group.id, group.name);
                                    setPendingDeleteId(null);
                                  }}
                                  className="px-2 py-1 text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                                >
                                  Usuń
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-medium text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                                >
                                  Nie
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(group.id)}
                                className="p-1.5 text-stone-300 hover:text-red-600 rounded-lg transition-colors"
                                title="Usuń grupę"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
