import JSZip from 'jszip';
import type { Recipe, RecipeGroup, ShoppingItem } from '../types/recipe';

export interface AppExportData {
  version: string;
  imageMode?: 'embedded' | 'folder';
  exportedAt: string;
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList?: ShoppingItem[];
}

export interface ExportResult {
  recipesCount: number;
  imagesCount: number;
}

export interface ImportResult {
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList?: ShoppingItem[];
  format: 'json' | 'zip';
  imagesCount: number;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeFileName(name: string): string {
  const polishMap: Record<string, string> = {
    ą: 'a',
    ć: 'c',
    ę: 'e',
    ł: 'l',
    ń: 'n',
    ó: 'o',
    ś: 's',
    ź: 'z',
    ż: 'z',
    Ą: 'a',
    Ć: 'c',
    Ę: 'e',
    Ł: 'l',
    Ń: 'n',
    Ó: 'o',
    Ś: 's',
    Ź: 'z',
    Ż: 'z',
  };

  const ascii = name
    .split('')
    .map((ch) => polishMap[ch] || ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return ascii.slice(0, 50) || 'przepis';
}

function mimeToExt(mimeType?: string, fallbackPath?: string): string {
  const lowerMime = (mimeType || '').toLowerCase();
  if (lowerMime.includes('png')) return 'png';
  if (lowerMime.includes('webp')) return 'webp';
  if (lowerMime.includes('gif')) return 'gif';
  if (lowerMime.includes('jpeg') || lowerMime.includes('jpg')) return 'jpg';

  if (fallbackPath) {
    const match = fallbackPath.toLowerCase().match(/\.(png|webp|gif|jpe?g)(?:$|\?)/);
    if (match) {
      return match[1] === 'jpeg' ? 'jpg' : match[1];
    }
  }
  return 'jpg';
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;

  const mime = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {
    blob: new Blob([bytes], { type: mime }),
    ext: mimeToExt(mime),
  };
}

function blobToRawDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Błąd odczytu obrazu'));
    reader.readAsDataURL(blob);
  });
}

async function blobToCompressedDataUrl(
  blob: Blob,
  maxWidth = 600,
  maxHeight = 450,
  quality = 0.8
): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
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
      img.onerror = () => reject(new Error('Nie udało się zdekodować obrazu'));
      img.src = objectUrl;
    });
    return dataUrl;
  } catch {
    return blobToRawDataUrl(blob);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function resolveThumbnailToDataUrl(thumbnail?: string): Promise<string> {
  if (!thumbnail) return '';
  if (thumbnail.startsWith('data:image/')) {
    return thumbnail;
  }

  try {
    const response = await fetch(thumbnail);
    if (!response.ok) return thumbnail;
    const blob = await response.blob();
    return await blobToCompressedDataUrl(blob);
  } catch {
    return thumbnail;
  }
}

async function resolveThumbnailToBinary(
  thumbnail?: string
): Promise<{ blob: Blob; ext: string } | null> {
  if (!thumbnail) return null;

  if (thumbnail.startsWith('data:image/')) {
    return dataUrlToBlob(thumbnail);
  }

  try {
    const response = await fetch(thumbnail);
    if (!response.ok) return null;
    const blob = await response.blob();
    return {
      blob,
      ext: mimeToExt(blob.type, thumbnail),
    };
  } catch {
    return null;
  }
}

function normalizeParsedPayload(parsed: unknown): {
  recipes: Recipe[];
  groups: RecipeGroup[];
  shoppingList: ShoppingItem[];
} {
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.recipes)) {
      return {
        recipes: obj.recipes as Recipe[],
        groups: Array.isArray(obj.groups) ? (obj.groups as RecipeGroup[]) : [],
        shoppingList: Array.isArray(obj.shoppingList)
          ? (obj.shoppingList as ShoppingItem[])
          : [],
      };
    }

    if (typeof obj.title === 'string' && Array.isArray(obj.ingredients)) {
      return {
        recipes: [obj as unknown as Recipe],
        groups: [],
        shoppingList: [],
      };
    }
  }

  if (Array.isArray(parsed)) {
    return {
      recipes: parsed as Recipe[],
      groups: [],
      shoppingList: [],
    };
  }

  throw new Error('Niepoprawny format pliku JSON z przepisami.');
}

/**
 * Mode 1: Export entire database as a single JSON file with ALL photos embedded as Base64 Data URLs
 */
export async function exportToJsonFile(
  recipes: Recipe[],
  groups: RecipeGroup[],
  shoppingList?: ShoppingItem[],
  customFilename?: string
): Promise<ExportResult> {
  let imagesCount = 0;

  const embeddedRecipes: Recipe[] = await Promise.all(
    recipes.map(async (recipe) => {
      const embeddedThumb = await resolveThumbnailToDataUrl(recipe.thumbnail);
      if (embeddedThumb) imagesCount++;
      return {
        ...recipe,
        thumbnail: embeddedThumb,
      };
    })
  );

  const exportPayload: AppExportData = {
    version: '1.1',
    imageMode: 'embedded',
    exportedAt: new Date().toISOString(),
    recipes: embeddedRecipes,
    groups,
    shoppingList: shoppingList || [],
  };

  const jsonString = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const filename =
    customFilename || `przepisy-kucharskie-${new Date().toISOString().slice(0, 10)}.json`;

  triggerBlobDownload(blob, filename);
  return { recipesCount: embeddedRecipes.length, imagesCount };
}

/**
 * Mode 2: Export as a ZIP archive containing `przepisy.json` + separate `zdjecia/` folder
 */
export async function exportToZipWithPhotos(
  recipes: Recipe[],
  groups: RecipeGroup[],
  shoppingList?: ShoppingItem[],
  customFilename?: string
): Promise<ExportResult> {
  const zip = new JSZip();
  const photosFolder = zip.folder('zdjecia');
  let imagesCount = 0;
  const usedNames = new Set<string>();

  const folderRecipes: Recipe[] = await Promise.all(
    recipes.map(async (recipe, idx) => {
      const binary = await resolveThumbnailToBinary(recipe.thumbnail);
      if (!binary || !photosFolder) {
        return { ...recipe };
      }

      const baseSlug = `${String(idx + 1).padStart(2, '0')}-${sanitizeFileName(recipe.title)}`;
      let fileName = `${baseSlug}.${binary.ext}`;
      let suffix = 2;
      while (usedNames.has(fileName)) {
        fileName = `${baseSlug}-${suffix}.${binary.ext}`;
        suffix++;
      }
      usedNames.add(fileName);

      photosFolder.file(fileName, binary.blob);
      imagesCount++;

      return {
        ...recipe,
        thumbnail: `zdjecia/${fileName}`,
      };
    })
  );

  const exportPayload: AppExportData = {
    version: '1.1',
    imageMode: 'folder',
    exportedAt: new Date().toISOString(),
    recipes: folderRecipes,
    groups,
    shoppingList: shoppingList || [],
  };

  zip.file('przepisy.json', JSON.stringify(exportPayload, null, 2));

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const filename =
    customFilename || `przepisy-ze-zdjeciami-${new Date().toISOString().slice(0, 10)}.zip`;

  triggerBlobDownload(zipBlob, filename);
  return { recipesCount: folderRecipes.length, imagesCount };
}

/**
 * Export a single recipe as JSON with its photo embedded inside
 */
export async function exportSingleRecipeToJson(recipe: Recipe): Promise<void> {
  const embeddedThumb = await resolveThumbnailToDataUrl(recipe.thumbnail);
  const recipeWithPhoto: Recipe = {
    ...recipe,
    thumbnail: embeddedThumb,
  };

  const jsonString = JSON.stringify(recipeWithPhoto, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const sanitizedTitle = recipe.title.replace(/[/\\?%*:|"<>]/g, '-').trim() || 'przepis';
  const filename = `${sanitizedTitle}.json`;

  triggerBlobDownload(blob, filename);
}

/**
 * Import recipes from either a `.json` file (embedded photos) or a `.zip` archive (`przepisy.json` + `zdjecia/` folder)
 */
export async function importFromJsonFile(file: File): Promise<ImportResult> {
  const isZip =
    file.name.toLowerCase().endsWith('.zip') ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed';

  if (isZip) {
    const zip = await JSZip.loadAsync(file);

    // Prefer root przepisy.json, fallback to any .json file in the archive
    const jsonEntry =
      zip.file('przepisy.json') ||
      Object.values(zip.files).find(
        (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.json')
      );

    if (!jsonEntry) {
      throw new Error('W archiwum ZIP nie znaleziono pliku JSON z przepisami.');
    }

    const jsonText = await jsonEntry.async('string');
    const parsed = JSON.parse(jsonText);
    const normalized = normalizeParsedPayload(parsed);

    let imagesCount = 0;
    const restoredRecipes: Recipe[] = await Promise.all(
      normalized.recipes.map(async (recipe) => {
        const thumb = recipe.thumbnail;
        if (!thumb) return recipe;

        if (thumb.startsWith('data:image/')) {
          imagesCount++;
          return recipe;
        }

        // Look up referenced photo inside the ZIP archive
        const cleanPath = thumb.replace(/^\.?\//, '');
        let photoEntry = zip.file(cleanPath);

        if (!photoEntry) {
          const lowerClean = cleanPath.toLowerCase();
          photoEntry =
            Object.values(zip.files).find(
              (entry) => !entry.dir && entry.name.toLowerCase() === lowerClean
            ) || null;
        }

        if (photoEntry) {
          const imgBlob = await photoEntry.async('blob');
          const dataUrl = await blobToCompressedDataUrl(imgBlob);
          imagesCount++;
          return {
            ...recipe,
            thumbnail: dataUrl,
          };
        }

        return recipe;
      })
    );

    return {
      recipes: restoredRecipes,
      groups: normalized.groups,
      shoppingList: normalized.shoppingList,
      format: 'zip',
      imagesCount,
    };
  }

  // Standard .json file
  const text = await file.text();
  const parsed = JSON.parse(text);
  const normalized = normalizeParsedPayload(parsed);

  const imagesCount = normalized.recipes.filter((r) => Boolean(r.thumbnail)).length;

  return {
    recipes: normalized.recipes,
    groups: normalized.groups,
    shoppingList: normalized.shoppingList,
    format: 'json',
    imagesCount,
  };
}
