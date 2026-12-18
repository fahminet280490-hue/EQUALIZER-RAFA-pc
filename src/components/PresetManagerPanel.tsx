import React, { useRef, useState } from 'react';
import { Check, Download, FileCode2, FolderUp, Plus, RotateCcw, Sliders, Trash2 } from 'lucide-react';
import { EqPreset } from '../types/audio';

interface PresetManagerPanelProps {
  presets: EqPreset[];
  activePresetId: string | null;
  isModified: boolean;
  abSlot: 'A' | 'B';
  onSelectPreset: (preset: EqPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onResetFlat: () => void;
  onSwitchAb: (slot: 'A' | 'B') => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenApoModal: () => void;
}

export const PresetManagerPanel: React.FC<PresetManagerPanelProps> = ({
  presets,
  activePresetId,
  isModified,
  abSlot,
  onSelectPreset,
  onSavePreset,
  onDeletePreset,
  onResetFlat,
  onSwitchAb,
  onExportJson,
  onImportJson,
  onOpenApoModal,
}) => {
  const [newName, setNewName] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setNewName('');
    setShowSaveForm(false);
  };

  return (
    <section className="rounded-md border border-[#1E2533] bg-[#11151E] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sliders className="h-4 w-4 text-amber-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100 truncate">Kontrol Preset Audio</h2>
        </div>

        {/* A / B Compare Switch */}
        <div className="flex items-center rounded border border-[#252D3D] bg-[#0B0E15] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onSwitchAb('A')}
            className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
              abSlot === 'A' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            A
          </button>
          <button
            type="button"
            onClick={() => onSwitchAb('B')}
            className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
              abSlot === 'B' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            B
          </button>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowSaveForm((prev) => !prev)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/12 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          Simpan Preset
        </button>
        <button
          type="button"
          onClick={onResetFlat}
          title="Reset semua band EQ ke 0.0 dB"
          className="inline-flex items-center justify-center gap-1 rounded border border-[#252D3D] bg-[#171C28] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Flat
        </button>
      </div>

      {/* New Custom Preset Form */}
      {showSaveForm && (
        <form onSubmit={handleSaveSubmit} className="flex items-center gap-1.5 rounded border border-[#252D3D] bg-[#0B0E15] p-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama preset baru..."
            maxLength={36}
            autoFocus
            className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Check className="h-3 w-3" />
            Simpan
          </button>
        </form>
      )}

      {/* Preset List */}
      <div className="max-h-[225px] overflow-y-auto space-y-1 pr-0.5">
        {presets.map((preset) => {
          const isActive = preset.id === activePresetId;
          return (
            <div
              key={preset.id}
              className={`group flex items-center justify-between gap-2 rounded border px-2.5 py-2 transition-colors ${
                isActive
                  ? 'border-amber-500/60 bg-amber-500/10'
                  : 'border-[#1C2230] bg-[#0E121B] hover:border-[#2B3548]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPreset(preset)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className={`truncate text-xs font-medium ${isActive ? 'text-amber-300' : 'text-slate-200'}`}>
                    {preset.name}
                  </span>
                  {isActive && isModified && (
                    <span className="font-mono text-[10px] text-amber-400 shrink-0">· diubah</span>
                  )}
                </div>
                <p className="truncate text-[11px] text-slate-500">{preset.description}</p>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <span className="font-mono text-[10px] text-slate-500">
                  {preset.category === 'custom' ? 'Kustom' : 'Pabrik'}
                </span>
                {preset.category === 'custom' && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    aria-label={`Hapus preset ${preset.name}`}
                    className="ml-1 rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Import / Export / Windows Equalizer APO Config */}
      <div className="pt-2 border-t border-[#1C2230] space-y-1.5">
        <input
          ref={importRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportJson(f);
            e.target.value = '';
          }}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#252D3D] bg-[#171C28] px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
          >
            <FolderUp className="h-3 w-3" />
            Impor JSON
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#252D3D] bg-[#171C28] px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            Ekspor JSON
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenApoModal}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
        >
          <FileCode2 className="h-3.5 w-3.5" />
          Ekspor Equalizer APO (Windows)
        </button>
      </div>
    </section>
  );
};
