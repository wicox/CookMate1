import type { Ingredient, Recipe, RecipeGroup, Step } from '../types/recipe';

const KNOWN_UNIT_ALIASES: Array<[RegExp, string]> = [
  [/^szklank[iaę]?$/i, 'szklanki'],
  [/^łyżk[iaę]?$/i, 'łyżki'],
  [/^łyżek$/i, 'łyżki'],
  [/^łyżeczk[iaę]?$/i, 'łyżeczki'],
  [/^łyżeczek$/i, 'łyżeczki'],
  [/^szt\.?$/i, 'szt.'],
  [/^x$/i, 'szt.'],
  [/^opakowani[ea]?$/i, 'opakowanie'],
  [/^puszk[iaę]?$/i, 'puszka'],
  [/^ząb(ek|ki|ków)$/i, 'ząbki'],
  [/^kulk[ia]?$/i, 'szt.'],
  [/^liści[e]?$/i, 'szt.'],
  [/^kostk[iaę]?$/i, 'szt.'],
  [/^kg\.?$/i, 'kg'],
  [/^dkg\.?$/i, 'dkg'],
  [/^g\.?$/i, 'g'],
  [/^ml\.?$/i, 'ml'],
  [/^l\.?$/i, 'l'],
];

function normalizeUnit(rawUnit: string): string {
  const cleaned = rawUnit.trim();
  for (const [pattern, target] of KNOWN_UNIT_ALIASES) {
    if (pattern.test(cleaned)) {
      return target;
    }
  }
  return cleaned;
}

function parseIngredientLine(line: string, idx: number, currentSection?: string): Ingredient {
  let clean = line.trim();
  let amount = '';
  let unit = '';
  let name = clean;

  // Match pattern like: "1 szt. szklanka cukru" or "0,75 szt. szklanki mleka" or "250 g maka" or "1x duża cebula" or "1,5-2 kg wołowiny"
  const match = clean.match(
    /^(\d+(?:[.,/ -]+\d+)?)\s*(?:szt\.?\s*)?(kg\.?|dkg\.?|g\.?|ml\.?|l\.?|szt\.?|x|szklank[iaę]?|łyżk[iaę]?|łyżek|łyżeczk[iaę]?|łyżeczek|opakowani[ea]?|puszk[iaę]?|ząb(?:ek|ki|ków)|kulk[ia]?|liści[e]?|kostk[iaę]?)?\s*(.*)$/i
  );

  if (match && match[1]) {
    amount = match[1].replace(',', '.').trim();
    const matchedUnit = match[2] ? normalizeUnit(match[2]) : '';
    let rest = (match[3] || '').trim();

    // Check if Cookmate added a second real unit right after "1 szt." (e.g. "1 szt. szklanka cukru" -> matchedUnit was empty because we skipped szt., or unit was caught)
    if (!matchedUnit) {
      const subUnitMatch = rest.match(
        /^(szklank[iaę]?|łyżk[iaę]?|łyżek|łyżeczk[iaę]?|łyżeczek|opakowani[ea]?|puszk[iaę]?|ząb(?:ek|ki|ków)|kulk[ia]?|liści[e]?)\s+(.*)$/i
      );
      if (subUnitMatch) {
        unit = normalizeUnit(subUnitMatch[1]);
        rest = subUnitMatch[2].trim();
      } else if (/^\d/.test(clean) && /\bszt\./i.test(clean)) {
        unit = 'szt.';
      }
    } else {
      unit = matchedUnit;
    }

    if (rest) {
      name = rest.charAt(0).toUpperCase() + rest.slice(1);
    }
  } else {
    // Pattern at end: "Mąka 500g" or "Ziemniaki 3 szt"
    const endMatch = clean.match(/^(.*?)\s+(\d+(?:[.,-]\d+)?)\s*(kg|dkg|g|ml|l|szt\.?)$/i);
    if (endMatch) {
      name = endMatch[1].trim();
      amount = endMatch[2].replace(',', '.');
      unit = normalizeUnit(endMatch[3]);
    }
  }

  return {
    id: `txt-ing-${Date.now()}-${idx}`,
    name: name || clean,
    amount,
    unit,
    ...(currentSection ? { section: currentSection } : {}),
  };
}

/**
 * Parses recipes pasted in Cookmate plain-text export format into Recipe[] and RecipeGroup[].
 */
export function parseCookmateText(rawText: string): {
  recipes: Recipe[];
  groups: RecipeGroup[];
} {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { recipes: [], groups: [] };

  // Split blocks separated by 2+ blank lines
  const blocks = normalized
    .split(/\n{3,}|\n\s*\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  // Fallback: if blocks only separated by single blank lines between recipes, split on lines starting a new recipe where previous section was Składniki/Wskazówki
  const refinedBlocks: string[] = [];
  if (blocks.length === 1) {
    const lines = normalized.split('\n');
    let buffer: string[] = [];
    let seenIngredients = false;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l === 'Składniki') seenIngredients = true;
      if (l === '' && i + 1 < lines.length && lines[i + 1].trim() === '' && buffer.length > 0) {
        refinedBlocks.push(buffer.join('\n'));
        buffer = [];
        seenIngredients = false;
        continue;
      }
      buffer.push(lines[i]);
    }
    if (buffer.length > 0) refinedBlocks.push(buffer.join('\n'));
  }

  const finalBlocks = refinedBlocks.length > blocks.length ? refinedBlocks : blocks;
  const parsedRecipes: Recipe[] = [];
  const discoveredGroupNames = new Set<string>();

  finalBlocks.forEach((block, bIdx) => {
    const rawLines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^Rated \d+ stars out of \d+/i.test(l) && l !== 'Przepis udostępniony');

    if (rawLines.length === 0) return;

    const title = rawLines[0];
    let groupName = '';
    let mode: 'meta' | 'opis' | 'skladniki' | 'wskazowki' = 'meta';
    const opisLines: string[] = [];
    const ingredientLines: Array<{ line: string; section?: string }> = [];
    const wskazowkiLines: string[] = [];
    let currentSection: string | undefined;

    for (let i = 1; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (/^Opis$/i.test(line)) {
        mode = 'opis';
        continue;
      }
      if (/^Składniki$/i.test(line)) {
        mode = 'skladniki';
        currentSection = undefined;
        continue;
      }
      if (/^Wskazówki$/i.test(line)) {
        mode = 'wskazowki';
        continue;
      }

      if (mode === 'meta') {
        if (!groupName) {
          groupName = line;
        }
      } else if (mode === 'opis') {
        opisLines.push(line);
      } else if (mode === 'skladniki') {
        if (/^[=≠-]{4,}$/.test(line)) {
          currentSection = currentSection ? 'Dodatkowa część' : 'Część 2';
          continue;
        }
        if (/^#.*#$/.test(line)) {
          currentSection = line.replace(/#/g, '').trim();
          continue;
        }
        if (line.endsWith(':') && !/^\d/.test(line)) {
          currentSection = line.slice(0, -1).trim();
          continue;
        }
        ingredientLines.push({ line, section: currentSection });
      } else if (mode === 'wskazowki') {
        wskazowkiLines.push(line);
      }
    }

    const recipeGroups = groupName ? [groupName] : ['Ogólne'];
    recipeGroups.forEach((g) => discoveredGroupNames.add(g));

    const ingredients: Ingredient[] = ingredientLines.map((item, idx) =>
      parseIngredientLine(item.line, idx, item.section)
    );

    const stepSources = wskazowkiLines.length > 0 ? wskazowkiLines : opisLines;
    const steps: Step[] =
      stepSources.length > 0
        ? stepSources.map((txt, sIdx) => ({
            id: `txt-step-${Date.now()}-${bIdx}-${sIdx}`,
            stepNumber: sIdx + 1,
            instruction: txt,
          }))
        : [
            {
              id: `txt-step-${Date.now()}-${bIdx}-0`,
              stepNumber: 1,
              instruction: 'Przygotować i połączyć wszystkie wymienione składniki.',
            },
          ];

    const now = new Date().toISOString();
    parsedRecipes.push({
      id: `rec-txt-${Date.now()}-${bIdx}`,
      title,
      description: opisLines.join(' ').slice(0, 220) || `Przepis z kolekcji ${recipeGroups[0]}`,
      thumbnail: '',
      prepTimeMinutes: 20,
      cookTimeMinutes: 30,
      servings: 4,
      difficulty: 'Średni',
      groups: recipeGroups,
      ingredients,
      steps,
      createdAt: now,
      updatedAt: now,
    });
  });

  const groups: RecipeGroup[] = Array.from(discoveredGroupNames).map((name) => ({
    id: `grp-${name.toLowerCase().replace(/[^a-z0-9ąćęłńóśźż]+/gi, '-')}`,
    name,
    icon: name === 'Wigilia' ? '🕯️' : name === 'Święta' ? '🎄' : '📖',
    description: `Grupa zaimportowana: ${name}`,
  }));

  return { recipes: parsedRecipes, groups };
}
