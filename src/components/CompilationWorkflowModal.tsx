import React from 'react';
import {
  X,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Cpu,
  GitBranch,
  Layers,
  Sparkles,
  RefreshCw,
  FileCode,
  Check,
} from 'lucide-react';
import type { CompilationReport } from '../utils/compilationWorkflow';

interface CompilationWorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: CompilationReport | null;
  isRunning: boolean;
  onRunCompilation: () => void;
  autoCompileOnSync: boolean;
  onToggleAutoCompile: (val: boolean) => void;
}

export const CompilationWorkflowModal: React.FC<CompilationWorkflowModalProps> = ({
  isOpen,
  onClose,
  report,
  isRunning,
  onRunCompilation,
  autoCompileOnSync,
  onToggleAutoCompile,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center font-bold">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">
                  Workflow Kompilacji & Weryfikacji
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 font-bold uppercase tracking-wider">
                  Automatyczny
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Natychmiastowa kompilacja po synchronizacji, uploadzie JSON i zdjęć
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          
          {/* Status Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-stone-50 border border-stone-200">
            <div>
              <div className="flex items-center gap-2">
                {isRunning ? (
                  <RefreshCw className="w-5 h-5 text-amber-600 animate-spin" />
                ) : report?.status === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : report?.status === 'warning' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600" />
                )}

                <span className="font-bold text-sm text-stone-900">
                  {isRunning
                    ? 'Kompilowanie i walidacja w toku...'
                    : report?.status === 'success'
                    ? 'Wszystkie moduły skompilowane pomyślnie'
                    : 'Kompilacja wymagała uwagi'}
                </span>
              </div>

              <p className="text-xs text-stone-500 mt-1">
                {report
                  ? `Ostatnie uruchomienie: ${report.timestamp} · Czas wykonania: ${report.totalDurationMs} ms (${report.recipesCount} przepisów, ~${report.totalThumbnailSizeKb} KB grafik)`
                  : 'Workflow czeka na pierwsze uruchomienie'}
              </p>
            </div>

            <button
              onClick={onRunCompilation}
              disabled={isRunning}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              <span>{isRunning ? 'Kompiluję...' : 'Uruchom kompilację'}</span>
            </button>
          </div>

          {/* Workflow Toggle */}
          <div className="flex items-center justify-between p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200/60">
            <div className="pr-4">
              <span className="text-xs font-bold text-amber-950 block">
                Automatyczny trigger po uploadzie / synchronizacji
              </span>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Kompiluj bazę, miniatury i indeksy natychmiast przy wczytaniu pliku JSON lub wgraniu grafiki.
              </p>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={autoCompileOnSync}
                onChange={(e) => onToggleAutoCompile(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
            </label>
          </div>

          {/* Pipeline Steps List */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
              Kroki pipeline'u kompilacji
            </h3>

            <div className="space-y-2.5">
              {report?.steps?.map((step, idx) => (
                <div
                  key={step.id}
                  className="flex items-start justify-between p-3 rounded-xl bg-white border border-stone-200 shadow-2xs"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-stone-100 flex items-center justify-center text-xs font-bold text-stone-600 shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div>
                      <h4 className="text-xs font-semibold text-stone-900">
                        {step.name}
                      </h4>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {step.details}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span className="text-[10px] text-stone-400 tabular-nums">
                      {step.durationMs} ms
                    </span>
                    {step.status === 'success' ? (
                      <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-semibold flex items-center gap-1">
                        <Check className="w-3 h-3 stroke-[2.5]" /> OK
                      </span>
                    ) : step.status === 'warning' ? (
                      <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-semibold">
                        Uwaga
                      </span>
                    ) : (
                      <span className="text-[11px] text-red-700 bg-red-50 px-2 py-0.5 rounded-md font-semibold">
                        Błąd
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* GitHub Actions CI/CD Integration Note */}
          <div className="p-4 rounded-2xl bg-stone-900 text-stone-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <GitBranch className="w-4 h-4" />
              <span>CI/CD Workflow w repozytorium (.github/workflows/compile.yml)</span>
            </div>
            <p className="text-[11px] text-stone-400 leading-relaxed">
              Utworzono regułę GitHub Actions, która przy każdym <code>git push</code>, uploadzie lub synchronizacji kodu automatycznie odpala proces kompilacji: instaluje zależności, wykonuje linting TypeScript (<code>tsc --noEmit</code>) oraz pełną kompilację Vite (<code>npm run build</code>).
            </p>
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
          <span className="text-[11px] text-stone-500">
            Kompilacja po synchronizacji i uploadzie jest aktywna
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl text-xs font-semibold transition-colors"
          >
            Zamknij
          </button>
        </div>

      </div>
    </div>
  );
};
