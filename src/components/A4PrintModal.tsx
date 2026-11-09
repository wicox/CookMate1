import React from 'react';
import { X, Printer, ChefHat, Clock, Users, Sparkles } from 'lucide-react';
import type { Recipe } from '../types/recipe';

interface A4PrintModalProps {
  recipe: Recipe | null;
  isOpen: boolean;
  onClose: () => void;
}

export const A4PrintModal: React.FC<A4PrintModalProps> = ({
  recipe,
  isOpen,
  onClose,
}) => {
  if (!isOpen || !recipe) return null;

  const handlePrint = () => {
    window.print();
  };

  const totalTime = (recipe.prepTimeMinutes || 0) + (recipe.cookTimeMinutes || 0);

  return (
    <div className="a4-print-overlay fixed inset-0 z-50 overflow-y-auto bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:static">
      
      {/* Top Floating Control Bar (Hidden when printing) */}
      <div className="no-print fixed top-4 right-4 z-50 flex items-center gap-2 bg-stone-900/90 backdrop-blur-md text-white p-2 rounded-2xl shadow-xl border border-stone-700">
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-md transition-colors"
        >
          <Printer className="w-4 h-4" />
          <span>Drukuj A4 (1 strona)</span>
        </button>
        <button
          onClick={onClose}
          className="p-2 text-stone-400 hover:text-white hover:bg-stone-800 rounded-xl transition-colors"
          title="Zamknij podgląd"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* The Printable A4 Sheet: Guaranteed 1 single page fit */}
      <div className="print-container bg-white w-full max-w-[210mm] max-h-[297mm] shadow-2xl p-6 sm:p-8 text-stone-900 print:shadow-none print:p-0 print:max-w-none print:w-full print:border-none print:m-0 rounded-2xl print:rounded-none flex flex-col justify-between">
        
        <div>
          {/* Header Ribbon with Compact Miniature Photo */}
          <div className="border-b-2 border-amber-600 pb-3 mb-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-[10px] font-bold text-amber-800 tracking-wider uppercase mb-0.5">
                  <span>{recipe.groups.join(' · ') || 'Książka Przepisów'}</span>
                  <span>/</span>
                  <span>Trudność: {recipe.difficulty}</span>
                </div>
                <h1 className="font-serif-culinary text-xl sm:text-2xl font-bold text-stone-900 leading-tight">
                  {recipe.title}
                </h1>
                {recipe.description && (
                  <p className="text-[11px] text-stone-600 italic mt-1 line-clamp-2 leading-snug">
                    {recipe.description}
                  </p>
                )}
              </div>

              {/* Compact Miniature Photo (Tidy 80x64px thumbnail) */}
              {recipe.thumbnail && (
                <div className="w-20 h-16 sm:w-24 sm:h-20 rounded-lg overflow-hidden shrink-0 border border-stone-200 bg-stone-100 shadow-2xs">
                  <img
                    src={recipe.thumbnail}
                    alt={recipe.title}
                    className="w-full h-full object-cover print-header-img"
                  />
                </div>
              )}
            </div>

            {/* Quick Metrics Bar (Single clean 1-line strip) */}
            <div className="mt-2.5 pt-2 border-t border-stone-100 flex items-center justify-between text-[10px] text-stone-700 font-medium">
              <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
                <span>
                  <strong>Porcje:</strong> {recipe.servings}
                </span>
                <span>
                  <strong>Przygotowanie:</strong> {recipe.prepTimeMinutes} min
                </span>
                <span>
                  <strong>Gotowanie/Pieczenie:</strong> {recipe.cookTimeMinutes} min
                </span>
                <span>
                  <strong>Łączny czas:</strong> {totalTime} min
                </span>
              </div>
              <span className="text-[9px] text-stone-400 hidden sm:inline">
                Cookmate PL · Przepis A4
              </span>
            </div>
          </div>

          {/* 2-Column Split: Składniki & Sposób Przygotowania */}
          <div className="grid grid-cols-12 gap-5 print:grid-cols-12">
            
            {/* Column 1: Składniki (40% width / 5 cols) */}
            <div className="col-span-5 bg-stone-50/80 p-3 rounded-xl border border-stone-200 print:bg-transparent print:border-stone-300 print:p-2.5">
              <h2 className="font-serif-culinary text-xs font-bold text-amber-950 pb-1.5 border-b border-amber-600 uppercase tracking-wider">
                Składniki
              </h2>

              <div className="mt-2 space-y-1.5 text-[9.5pt] leading-tight">
                {recipe.ingredients.map((ing, idx) => (
                  <div key={ing.id || idx} className="flex items-start gap-1.5">
                    {/* Small Paper Checkbox */}
                    <span className="w-3 h-3 rounded-xs border border-stone-400 shrink-0 mt-0.5 inline-block" />
                    <div className="flex-1 min-w-0">
                      <span className="font-medium text-stone-900 leading-tight">
                        {ing.name}
                      </span>
                      {ing.section && (
                        <span className="block text-[8.5pt] text-stone-400 italic">
                          ({ing.section})
                        </span>
                      )}
                    </div>
                    {(ing.amount || ing.unit) && (
                      <span className="font-bold tabular-nums text-amber-900 shrink-0 text-right ml-1">
                        {ing.amount} {ing.unit}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Column 2: Sposób Przygotowania (60% width / 7 cols) */}
            <div className="col-span-7 space-y-2 text-[9.5pt]">
              <h2 className="font-serif-culinary text-xs font-bold text-amber-950 pb-1.5 border-b border-amber-600 uppercase tracking-wider">
                Sposób przygotowania
              </h2>

              <div className="space-y-2">
                {recipe.steps.map((st, idx) => (
                  <div key={st.id || idx} className="leading-snug">
                    <p className="text-stone-800">
                      <strong className="text-amber-900 font-bold mr-1">
                        {idx + 1}.
                      </strong>
                      <span>{st.instruction}</span>
                      {st.timerMinutes && (
                        <span className="text-stone-500 font-medium italic text-[8.5pt] ml-1">
                          (⏱ {st.timerMinutes} min)
                        </span>
                      )}
                    </p>
                    {st.tip && (
                      <p className="text-[8.5pt] text-amber-900 italic mt-0.5 pl-1.5 border-l-2 border-amber-400 bg-amber-50/50 py-0.5">
                        💡 {st.tip}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Chef Notes (Compact) */}
              {recipe.notes && (
                <div className="mt-3 p-2 rounded-lg bg-stone-100/70 border border-stone-200 text-[8.5pt] text-stone-700 leading-tight">
                  <strong className="text-stone-900 mr-1">Wskazówki:</strong>
                  <span className="italic">{recipe.notes}</span>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Footer (1 line) */}
        <div className="mt-4 pt-2 border-t border-stone-200 text-center text-[8.5pt] text-stone-400 print:mt-3">
          Wydrukowano z aplikacji Książka Przepisów Cookmate PL · Smacznego!
        </div>

      </div>
    </div>
  );
};
