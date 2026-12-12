import React, { useState, useRef } from 'react';
import {
  X,
  FileJson,
  Download,
  Upload,
  Check,
  AlertCircle,
  FileCode,
  ClipboardPaste,
  Sparkles,
} from 'lucide-react';
import type { Recipe, RecipeGroup, ShoppingItem } from '../types/recipe';
import { exportToJsonFile, importFromJsonFile } from '../utils/jsonSync';
import { parseCookmateText } from '../utils/cookmateTextParser';

interface JsonSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList: ShoppingItem[];
  onImportSuccess: (data: {
    recipes: Recipe[];
    groups: RecipeGroup[];
    shoppingList?: ShoppingItem[];
    mode: 'merge' | 'replace';
  }) => void;
}

export const JsonSyncModal: React.FC<JsonSyncModalProps> = ({
  isOpen,
  onClose,
  recipes,
  groups,
  shoppingList,
  onImportSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'json' | 'paste'>('json');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawPasteText, setRawPasteText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<{
    recipes: Recipe[];
    groups: RecipeGroup[];
    shoppingList?: ShoppingItem[];
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoadingBundle, setIsLoadingBundle] = useState(false);

  if (!isOpen) return null;

  // Handle Export current app recipes
  const handleExportAll = () => {
    exportToJsonFile(recipes, groups, shoppingList);
    setSuccessMsg('Pomyślnie wyeksportowano plik JSON!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  // Load or download the pre-converted 25 Cookmate recipes bundle
  const handleLoadConvertedBundle = async (downloadOnly: boolean) => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoadingBundle(true);
    try {
      const res = await fetch('./przepisy-cookmate.json');
      if (!res.ok) throw new Error('Nie znaleziono pliku przepisy-cookmate.json');
      const data = await res.json();

      if (downloadOnly) {
        exportToJsonFile(data.recipes, data.groups || [], data.shoppingList || [], 'przepisy-cookmate.json');
        setSuccessMsg(`Pobrano gotowy plik przepisy-cookmate.json (${data.recipes.length} przepisów)!`);
        setTimeout(() => setSuccessMsg(''), 3500);
      } else {
        setSelectedFile(null);
        setParsedPreview({
          recipes: data.recipes || [],
          groups: data.groups || [],
          shoppingList: data.shoppingList || [],
        });
      }
    } catch (err) {
      setErrorMsg('Błąd wczytywania paczki JSON: ' + (err as Error).message);
    } finally {
      setIsLoadingBundle(false);
    }
  };

  // Handle File Selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSelectedFile(file);

    try {
      const data = await importFromJsonFile(file);
      setParsedPreview(data);
    } catch (err) {
      setErrorMsg((err as Error).message);
      setParsedPreview(null);
    }
  };

  // Parse pasted Cookmate text
  const handleParseCookmatePaste = () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!rawPasteText.trim()) {
      setErrorMsg('Wklej najpierw tekst z przepisami.');
      return;
    }
    const parsed = parseCookmateText(rawPasteText);
    if (parsed.recipes.length === 0) {
      setErrorMsg('Nie udało się rozpoznać żadnego przepisu w wklejonym tekście.');
      return;
    }
    setSelectedFile(null);
    setParsedPreview({
      recipes: parsed.recipes,
      groups: parsed.groups,
      shoppingList: [],
    });
  };

  // Download parsed preview directly as JSON
  const handleDownloadPreviewJson = () => {
    if (!parsedPreview) return;
    exportToJsonFile(
      parsedPreview.recipes,
      parsedPreview.groups || [],
      parsedPreview.shoppingList || [],
      'przepisy-konwertowane.json'
    );
    setSuccessMsg('Pobrano skonwertowany plik .json!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  // Confirm Import with Immediate Compilation
  const handleConfirmImport = () => {
    if (!parsedPreview) return;
    onImportSuccess({
      ...parsedPreview,
      mode: importMode,
    });
    setSuccessMsg(
      `Pomyślnie zaimportowano ${parsedPreview.recipes.length} przepisów! Uruchomiono automatyczną kompilację i weryfikację bazy.`
    );
    setTimeout(() => {
      setParsedPreview(null);
      setRawPasteText('');
      onClose();
    }, 1400);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif-culinary text-lg font-bold text-stone-900">
                Zapisz / Otwórz plik JSON
              </h2>
              <p className="text-[11px] text-stone-500">
                Eksport, import plików JSON oraz konwerter tekstu z Cookmate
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

        {/* Mode Switcher Tabs */}
        <div className="px-6 pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('json');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'json'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 text-sky-600" />
              Plik JSON (.json)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('paste');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'paste'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-amber-600" />
              Wklej tekst (Cookmate → JSON)
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-medium">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeTab === 'json' && (
            <>
              {/* Quick Bundle from User's Attached File */}
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-950 flex items-center gap-1.5 mb-1">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      Gotowy plik JSON z Twoich przepisów (25 szt.)
                    </h3>
                    <p className="text-xs text-amber-900/80 leading-relaxed">
                      Twoja kolekcja z załącznika (m.in. Wigilia, Święta, Chrzan, Fasola, Flaki, Orzechowiec, Strogonow, Andrut, Snikers) została przekonwertowana do pliku <code>przepisy-cookmate.json</code>.
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isLoadingBundle}
                    onClick={() => handleLoadConvertedBundle(true)}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white hover:bg-amber-100/60 text-amber-950 border border-amber-300 font-semibold text-xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-700" />
                    Pobierz plik .json
                  </button>
                  <button
                    type="button"
                    disabled={isLoadingBundle}
                    onClick={() => handleLoadConvertedBundle(false)}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-xs transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Wczytaj do aplikacji
                  </button>
                </div>
              </div>

              {/* Section 1: Export JSON */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5 mb-1">
                  <Download className="w-4 h-4 text-amber-600" />
                  Eksportuj obecne przepisy do JSON
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Pobierz plik ze wszystkimi Twoimi przepisami ({recipes.length}), grupami ({groups.length}) oraz listą zakupów wraz ze skompresowanymi miniaturkami.
                </p>

                <button
                  onClick={handleExportAll}
                  className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-medium text-xs shadow-xs transition-colors"
                >
                  <Download className="w-4 h-4 text-amber-400" />
                  Pobierz plik .json ({recipes.length} przepisów)
                </button>
              </div>

              {/* Section 2: Import JSON */}
              <div className="p-4 rounded-2xl bg-white border border-stone-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5 mb-1">
                  <Upload className="w-4 h-4 text-sky-600" />
                  Otwórz własny plik JSON z dysku
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed mb-3">
                  Wybierz wcześniej wyeksportowany plik JSON, aby wczytać przepisy wraz ze zdjęciami miniaturkami.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {!parsedPreview && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-5 rounded-2xl border-2 border-dashed border-stone-300 hover:border-sky-500 hover:bg-sky-50/30 flex flex-col items-center justify-center text-stone-600 transition-colors"
                  >
                    <FileCode className="w-7 h-7 text-stone-400 mb-1.5 stroke-1" />
                    <span className="text-xs font-semibold text-stone-800">
                      Wybierz plik .json z dysku
                    </span>
                    <span className="text-[11px] text-stone-400 mt-0.5">
                      Kliknij tutaj, aby załadować
                    </span>
                  </button>
                )}
              </div>
            </>
          )}

          {activeTab === 'paste' && (
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5 mb-1">
                  <ClipboardPaste className="w-4 h-4 text-amber-600" />
                  Wklej przepisy w formacie Cookmate
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Wklej jeden lub wiele przepisów skopiowanych z Cookmate (z polami <em>Opis</em>, <em>Składniki</em>, <em>Wskazówki</em>). Konwerter automatycznie rozpozna grupy, składniki i kroki.
                </p>
              </div>

              <textarea
                rows={7}
                value={rawPasteText}
                onChange={(e) => setRawPasteText(e.target.value)}
                placeholder={'Andrut\nŚwięta\nOpis\n...\nSkładniki\n1 szt. szklanka cukru\n...'}
                className="w-full text-xs p-3 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 font-mono"
              />

              <button
                type="button"
                onClick={handleParseCookmatePaste}
                className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs transition-colors"
              >
                Przekonwertuj tekst na JSON
              </button>
            </div>
          )}

          {/* Shared Preview & Confirm Import Box */}
          {parsedPreview && (
            <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-950">
                  {selectedFile ? `Plik: ${selectedFile.name}` : 'Gotowe do wczytania / zapisu'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setParsedPreview(null);
                    setSelectedFile(null);
                  }}
                  className="text-[11px] text-red-600 hover:underline"
                >
                  Wyczyść podgląd
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white p-2 rounded-lg border border-sky-100">
                  <span className="text-[10px] text-stone-500 block">Przepisy</span>
                  <span className="font-bold text-stone-900">{parsedPreview.recipes.length} pozycji</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-sky-100">
                  <span className="text-[10px] text-stone-500 block">Grupy</span>
                  <span className="font-bold text-stone-900">{parsedPreview.groups?.length || 0} grup</span>
                </div>
              </div>

              {/* Import Mode selection */}
              <div className="pt-1">
                <label className="text-[11px] font-semibold text-stone-700 block mb-1">
                  Tryb wczytywania do aplikacji:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${importMode === 'merge' ? 'bg-white border-sky-500 font-semibold' : 'bg-transparent border-stone-200'}`}>
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                    />
                    <span>Dołącz do obecnych</span>
                  </label>

                  <label className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${importMode === 'replace' ? 'bg-white border-red-500 font-semibold text-red-700' : 'bg-transparent border-stone-200'}`}>
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                    />
                    <span>Zastąp wszystko</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2 bg-amber-500/10 rounded-lg text-[11px] text-amber-900 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span>Automatyczny workflow: Po kliknięciu od razu wykona się kompilacja miniatur, indeksów i szablonów.</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadPreviewJson}
                  className="py-2 px-3 rounded-xl bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600" />
                  Zapisz jako .json
                </button>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="py-2 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors"
                >
                  Wczytaj i skompiluj przepisy
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
