export const DEFAULT_UNITS: string[] = [
  'g',
  'kg',
  'ml',
  'l',
  'szt.',
  'łyżki',
  'łyżeczki',
  'szklanki',
  'szczypta',
  'opakowanie',
  'ząbki',
  'garść',
  'plasterki',
  'pęczek',
  'puszka',
  'do smaku',
];

const UNITS_STORAGE_KEY = 'cookmate_custom_units_v1';

export function getAvailableUnits(): string[] {
  try {
    const saved = localStorage.getItem(UNITS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Merge default and saved unique
        const merged = Array.from(new Set([...DEFAULT_UNITS, ...parsed]));
        return merged;
      }
    }
  } catch (e) {
    console.warn('Error reading custom units', e);
  }
  return DEFAULT_UNITS;
}

export function saveCustomUnits(units: string[]): void {
  try {
    localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(units));
  } catch (e) {
    console.warn('Error saving custom units', e);
  }
}

export function addUnitToList(newUnit: string, currentList: string[]): string[] {
  const trimmed = newUnit.trim();
  if (!trimmed || currentList.includes(trimmed)) return currentList;
  const updated = [...currentList, trimmed];
  saveCustomUnits(updated);
  return updated;
}

export function removeUnitFromList(unitToRemove: string, currentList: string[]): string[] {
  const updated = currentList.filter((u) => u !== unitToRemove);
  saveCustomUnits(updated);
  return updated;
}
