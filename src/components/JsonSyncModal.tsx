import React, { useState, useRef } from 'react';
import {
  X,
  FileJson,
  FolderArchive,
  Upload,
  Check,
  AlertCircle,
  ClipboardPaste,
} from 'lucide-react';
import type { Recipe, RecipeGroup, ShoppingItem } from '../types/recipe';
import {
  exportToJsonFile,
  exportToZipWithPhotos,
  importFromJsonFile,
} from '../utils/jsonSync';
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
  const [activeTab, setActiveTab] = useState<'file' | 'paste'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawPasteText, setRawPasteText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<{
    recipes: Recipe[];
    groups: RecipeGroup[];
    shoppingList?: ShoppingItem[];
    imagesCount: number;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isExporting, setIsExporting] = useState<'json' | 'zip' | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  if (!isOpen) return null;

  const handleExportEmbeddedJson = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsExporting('json');
    try {
      const res = await exportToJsonFile(recipes, groups, shoppingList);
      setSuccessMsg(
        `Zapisano plik JSON (${res.recipesCount} przepisów, ${res.imagesCount} wbudowanych zdjęć).`
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg('Błąd podczas zapisu JSON: ' + (err as Error).message);
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportZip = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsExporting('zip');
    try {
      const res = await exportToZipWithPhotos(recipes, groups, shoppingList);
      setSuccessMsg(
        `Zapisano archiwum ZIP (${res.recipesCount} przepisów, ${res.imagesCount} zdjęć w folderze zdjecia/).`
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg('Błąd podczas tworzenia archiwum ZIP: ' + (err as Error).message);
    } finally {
      setIsExporting(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSelectedFile(file);
    setIsLoadingFile(true);

    try {
      const data = await importFromJsonFile(file);
      setParsedPreview({
        recipes: data.recipes,
        groups: data.groups,
        shoppingList: data.shoppingList,
        imagesCount: data.imagesCount,
      });
    } catch (err) {
      setErrorMsg((err as Error).message);
      setParsedPreview(null);
    } finally {
      setIsLoadingFile(false);
      e.target.value = '';
    }
  };

  const handleLoadBuiltInBundle = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoadingFile(true);
    try {
      const res = await fetch('./przepisy-cookmate.json');
      if (!res.ok) throw new Error('Nie znaleziono wbudowanego zestawu przepisów.');
      const data = await res.json();
      const loadedRecipes: Recipe[] = data.recipes || [];
      setSelectedFile(null);
      setParsedPreview({
        recipes: loadedRecipes,
        groups: data.groups || [],
        shoppingList: data.shoppingList || [],
        imagesCount: loadedRecipes.filter((r) => Boolean(r.thumbnail)).length,
      });
    } catch (err) {
      setErrorMsg('Błąd wczytywania zestawu: ' + (err as Error).message);
    } finally {
      setIsLoadingFile(false);
    }
  };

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
      imagesCount: 0,
    });
  };

  const handleConfirmImport = () => {
    if (!parsedPreview) return;
    onImportSuccess({
      recipes: parsedPreview.recipes,
      groups: parsedPreview.groups,
      shoppingList: parsedPreview.shoppingList,
      mode: importMode,
    });
    setSuccessMsg(
      `Wczytano ${parsedPreview.recipes.length} przepisów (${parsedPreview.imagesCount} zdjęć).`
    );
    setTimeout(() => {
      setParsedPreview(null);
      setSelectedFile(null);
      setRawPasteText('');
      onClose();
    }, 1000);
  };

  const recipesWithPhotosCount = recipes.filter((r) => Boolean(r.thumbnail)).length;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif-culinary text-lg font-bold text-stone-900">
                Zapisz i otwórz przepisy
              </h2>
              <p className="text-[11px] text-stone-500">
                Plik JSON ze zdjęciami lub archiwum ZIP z folderem zdjęć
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

        {/* Simple Tab Switcher */}
        <div className="px-6 pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('file');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'file'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 text-sky-600" />
              Plik JSON / ZIP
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
              Wklej tekst (Cookmate)
            </button>
          </div>
        </div>

        {/* Body */}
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

          {activeTab === 'file' ? (
            <>
              {/* Section 1: Export (strictly 2 clear buttons) */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800">
                    Zapisz na dysk ({recipes.length} przepisów · {recipesWithPhotosCount} zdjęć)
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Wybierz format zapisu zdjęć: wbudowane w plik JSON lub osobny katalog w ZIP.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={handleExportEmbeddedJson}
                    className="flex flex-col items-start gap-1 p-3 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white text-left transition-colors shadow-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                      <FileJson className="w-4 h-4 text-amber-400" />
                      {isExporting === 'json' ? 'Zapisywanie...' : 'Plik .json ze zdjęciami'}
                    </span>
                    <span className="text-[11px] text-stone-300 leading-snug">
                      Wszystko w jednym pliku JSON (zdjęcia zapisane w środku)
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={handleExportZip}
                    className="flex flex-col items-start gap-1 p-3 rounded-xl bg-white hover:bg-amber-50/70 disabled:opacity-60 text-stone-900 border border-stone-300 text-left transition-colors shadow-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                      <FolderArchive className="w-4 h-4 text-amber-600" />
                      {isExporting === 'zip' ? 'Pakowanie ZIP...' : 'Paczka .zip (JSON + zdjęcia)'}
                    </span>
                    <span className="text-[11px] text-stone-500 leading-snug">
                      Plik przepisy.json oraz osobny folder zdjecia/ w archiwum
                    </span>
                  </button>
                </div>
              </div>

              {/* Section 2: Import (.json or .zip) */}
              <div className="p-4 rounded-2xl bg-white border border-stone-200 space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800">
                    Otwórz plik z dysku
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Obsługuje pliki <strong>.json</strong> oraz paczki <strong>.zip</strong> z katalogiem zdjęć.
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.zip,application/json,application/zip"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {!parsedPreview && (
                  <>
                    <button
                      type="button"
                      disabled={isLoadingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-5 rounded-2xl border-2 border-dashed border-stone-300 hover:border-sky-500 hover:bg-sky-50/30 flex flex-col items-center justify-center text-stone-600 transition-colors"
                    >
                      <Upload className="w-6 h-6 text-stone-400 mb-1.5 stroke-1.5" />
                      <span className="text-xs font-semibold text-stone-800">
                        {isLoadingFile ? 'Wczytywanie pliku...' : 'Wybierz plik .json lub .zip'}
                      </span>
                      <span className="text-[11px] text-stone-400 mt-0.5">
                        Zdjęcia zostaną automatycznie odtworzone
                      </span>
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={isLoadingFile}
                        onClick={handleLoadBuiltInBundle}
                        className="text-[11px] text-amber-700 hover:text-amber-800 hover:underline font-medium"
                      >
                        Lub wczytaj gotowy zestaw 25 przepisów z Cookmate
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800">
                  Wklej przepisy w formacie Cookmate
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Wklej tekst z polami <em>Opis</em>, <em>Składniki</em>, <em>Wskazówki</em>.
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
                Przetwórz wklejony tekst
              </button>
            </div>
          )}

          {/* Import Preview */}
          {parsedPreview && (
            <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-950 truncate pr-2">
                  {selectedFile ? `Plik: ${selectedFile.name}` : 'Gotowe do wczytania'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setParsedPreview(null);
                    setSelectedFile(null);
                  }}
                  className="text-[11px] text-red-600 hover:underline shrink-0"
                >
                  Anuluj
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-white p-2 rounded-lg border border-sky-100">
                  <span className="text-[10px] text-stone-500 block">Przepisy</span>
                  <span className="font-bold text-stone-900 tabular-nums">
                    {parsedPreview.recipes.length}
                  </span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-sky-100">
                  <span className="text-[10px] text-stone-500 block">Grupy</span>
                  <span className="font-bold text-stone-900 tabular-nums">
                    {parsedPreview.groups?.length || 0}
                  </span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-sky-100">
                  <span className="text-[10px] text-stone-500 block">Zdjęcia</span>
                  <span className="font-bold text-stone-900 tabular-nums">
                    {parsedPreview.imagesCount}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label
                  className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                    importMode === 'merge'
                      ? 'bg-white border-sky-500 font-semibold'
                      : 'bg-transparent border-stone-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                  />
                  <span>Dołącz do obecnych</span>
                </label>

                <label
                  className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                    importMode === 'replace'
                      ? 'bg-white border-red-500 font-semibold text-red-700'
                      : 'bg-transparent border-stone-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  <span>Zastąp wszystko</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleConfirmImport}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors"
              >
                Wczytaj do aplikacji
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
