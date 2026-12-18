import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  FolderOpen,
  Layers,
  Plus,
  Power,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { VST_PLUGIN_CATALOG } from '../data/vstCatalog';
import { BuiltinVstType, ExternalVstEntry, VstPluginInstance } from '../types/audio';

interface VstPluginRackProps {
  plugins: VstPluginInstance[];
  rackBypassed: boolean;
  externalVsts: ExternalVstEntry[];
  onToggleRackBypass: () => void;
  onAddPlugin: (type: BuiltinVstType) => void;
  onTogglePlugin: (instanceId: string) => void;
  onRemovePlugin: (instanceId: string) => void;
  onMovePlugin: (instanceId: string, direction: -1 | 1) => void;
  onUpdateParam: (instanceId: string, key: string, value: number) => void;
  onResetPluginParams: (instanceId: string) => void;
  onAddExternalVst: (entry: Omit<ExternalVstEntry, 'id'>) => void;
  onToggleExternalVst: (id: string) => void;
  onRemoveExternalVst: (id: string) => void;
}

export const VstPluginRack: React.FC<VstPluginRackProps> = ({
  plugins,
  rackBypassed,
  externalVsts,
  onToggleRackBypass,
  onAddPlugin,
  onTogglePlugin,
  onRemovePlugin,
  onMovePlugin,
  onUpdateParam,
  onResetPluginParams,
  onAddExternalVst,
  onToggleExternalVst,
  onRemoveExternalVst,
}) => {
  const [tab, setTab] = useState<'dsp' | 'windows_dll'>('dsp');
  const [selectedId, setSelectedId] = useState<string | null>(() => plugins[0]?.instanceId ?? null);
  const [showCatalog, setShowCatalog] = useState(false);

  // External Windows VST2 (.dll) form state
  const [dllName, setDllName] = useState('');
  const [dllPath, setDllPath] = useState('');
  const [dllParams, setDllParams] = useState('');
  const dllFileRef = useRef<HTMLInputElement>(null);

  const activePlugin = plugins.find((p) => p.instanceId === selectedId) ?? plugins[0] ?? null;
  const activeSchema = activePlugin
    ? VST_PLUGIN_CATALOG.find((c) => c.type === activePlugin.type) ?? null
    : null;

  const activeCount = plugins.filter((p) => p.enabled).length;

  const handlePickDllFile = (file: File | undefined) => {
    if (!file) return;
    const cleanName = file.name.replace(/\.(dll|vst3)$/i, '');
    setDllName(cleanName);
    setDllPath(`C:\\Program Files\\VstPlugins\\${file.name}`);
  };

  const handleSubmitExternal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dllPath.trim()) return;
    onAddExternalVst({
      name: dllName.trim() || dllPath.split(/[/\\]/).pop() || 'VST2 Plugin',
      dllPath: dllPath.trim(),
      paramsString: dllParams.trim(),
      enabled: true,
    });
    setDllName('');
    setDllPath('');
    setDllParams('');
  };

  return (
    <section id="vst-plugin" className="rounded-md border border-[#1E2533] bg-[#11151E] p-4 space-y-3.5">
      {/* Rack Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="h-4 w-4 text-cyan-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100 truncate">VST Plugin Rack</h2>
          <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
            · {activeCount}/{plugins.length} Aktif
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Sub-mode Segmented Control */}
          <div className="flex items-center rounded border border-[#252D3D] bg-[#0B0E15] p-0.5">
            <button
              type="button"
              onClick={() => setTab('dsp')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                tab === 'dsp' ? 'bg-[#1D2434] text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              DSP Real-Time
            </button>
            <button
              type="button"
              onClick={() => setTab('windows_dll')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                tab === 'windows_dll' ? 'bg-[#1D2434] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              VST2 Windows (.dll)
            </button>
          </div>

          {tab === 'dsp' && (
            <>
              <button
                type="button"
                onClick={onToggleRackBypass}
                className={`rounded border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  rackBypassed
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                    : 'border-cyan-500/40 bg-cyan-500/12 text-cyan-300'
                }`}
              >
                {rackBypassed ? 'Rack Bypass' : 'Rack Aktif'}
              </button>
              <button
                type="button"
                onClick={() => setShowCatalog((v) => !v)}
                className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah VST
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'dsp' ? (
        <div className="space-y-3">
          {/* Plugin Catalog Picker */}
          {showCatalog && (
            <div className="rounded border border-[#252D3D] bg-[#0B0E15] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Pilih Modul VST DSP untuk Ditambahkan ke Rantai</span>
                <button
                  type="button"
                  onClick={() => setShowCatalog(false)}
                  className="text-[11px] text-slate-400 hover:text-slate-200"
                >
                  Tutup
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {VST_PLUGIN_CATALOG.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => {
                      onAddPlugin(item.type);
                      setShowCatalog(false);
                    }}
                    className="flex flex-col items-start rounded border border-[#1E2533] bg-[#11151E] p-2.5 text-left hover:border-amber-500/50 transition-colors"
                  >
                    <span className="text-xs font-semibold text-slate-100">{item.name}</span>
                    <span className="text-[10px] font-mono text-amber-400 mt-0.5">
                      {item.vendor} · {item.category}
                    </span>
                    <span className="text-[11px] text-slate-400 mt-1 line-clamp-2">{item.description}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Serial VST Signal Chain Slots */}
          {plugins.length === 0 ? (
            <div className="rounded border border-dashed border-[#252D3D] bg-[#0B0E15] px-4 py-6 text-center space-y-2">
              <p className="text-xs text-slate-400">
                Belum ada modul VST terpasang pada rantai sinyal (EQ-15 → Stereo Matrix → VST Rack → Limiter).
              </p>
              <button
                type="button"
                onClick={() => setShowCatalog(true)}
                className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Pasang Plugin VST Pertama
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {plugins.map((plugin, idx) => {
                const isSelected = activePlugin?.instanceId === plugin.instanceId;
                const schema = VST_PLUGIN_CATALOG.find((c) => c.type === plugin.type);

                return (
                  <div
                    key={plugin.instanceId}
                    onClick={() => setSelectedId(plugin.instanceId)}
                    className={`cursor-pointer rounded border p-2.5 transition-colors ${
                      isSelected
                        ? 'border-amber-500/60 bg-[#161C29]'
                        : 'border-[#1E2533] bg-[#0B0E15] hover:border-[#2C364A]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-slate-500">0{idx + 1}.</span>
                          <span className="truncate text-xs font-semibold text-slate-100">{plugin.name}</span>
                        </div>
                        <p className="truncate text-[10px] text-slate-400 mt-0.5">
                          {schema?.vendor} · {schema?.category}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePlugin(plugin.instanceId);
                        }}
                        title={plugin.enabled ? 'Bypass Plugin' : 'Aktifkan Plugin'}
                        className={`flex h-6 w-6 items-center justify-center rounded border transition-colors shrink-0 ${
                          plugin.enabled && !rackBypassed
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-[#252D3D] bg-[#171C28] text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-[#1C2230]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMovePlugin(plugin.instanceId, -1);
                          }}
                          title="Geser lebih awal di rantai"
                          className="rounded p-1 text-slate-400 hover:bg-[#1E2533] hover:text-white disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === plugins.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMovePlugin(plugin.instanceId, 1);
                          }}
                          title="Geser lebih akhir di rantai"
                          className="rounded p-1 text-slate-400 hover:bg-[#1E2533] hover:text-white disabled:opacity-30"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemovePlugin(plugin.instanceId);
                        }}
                        title="Hapus plugin dari rack"
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active VST Parameter Inspector */}
          {activePlugin && activeSchema && (
            <div className="rounded border border-[#1E2533] bg-[#0B0E15] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1A202D] pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-100 truncate">
                    Parameter: {activePlugin.name}
                  </span>
                  <span className="text-[11px] text-slate-500 truncate">
                    · {activePlugin.enabled && !rackBypassed ? 'Aktif memproses audio' : 'Bypass'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onResetPluginParams(activePlugin.instanceId)}
                  className="inline-flex items-center gap-1 rounded border border-[#252D3D] bg-[#171C28] px-2 py-1 text-[11px] text-slate-300 hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  Default
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
                {activeSchema.params.map((schema) => {
                  const val = activePlugin.params[schema.key] ?? schema.defaultValue;
                  return (
                    <div key={schema.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">{schema.label}</span>
                        <span className="font-mono tabular-nums text-amber-400">
                          {Number.isInteger(schema.step) ? val : val.toFixed(1)} {schema.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={schema.min}
                        max={schema.max}
                        step={schema.step}
                        value={val}
                        onChange={(e) => onUpdateParam(activePlugin.instanceId, schema.key, Number(e.target.value))}
                        className="studio-slider w-full"
                        aria-label={`${activePlugin.name} ${schema.label}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* External Windows VST2 (.dll) Mapper for Equalizer APO */
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-slate-400">
            Daftarkan path plugin VST2 Windows (<span className="font-mono text-slate-200">.dll</span>) untuk diekspor otomatis sebagai instruksi <span className="font-mono text-cyan-300">VSTPlugin: Library</span> ke dalam file <span className="font-mono text-slate-200">config.txt</span> Equalizer APO.
          </p>

          <form onSubmit={handleSubmitExternal} className="rounded border border-[#1E2533] bg-[#0B0E15] p-3 space-y-2.5">
            <input
              ref={dllFileRef}
              type="file"
              accept=".dll,.vst3"
              className="hidden"
              onChange={(e) => {
                handlePickDllFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={dllName}
                onChange={(e) => setDllName(e.target.value)}
                placeholder="Nama Plugin (cth: LoudMax64)"
                className="rounded border border-[#252D3D] bg-[#11151E] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <div className="sm:col-span-2 flex gap-1.5">
                <input
                  type="text"
                  value={dllPath}
                  onChange={(e) => setDllPath(e.target.value)}
                  placeholder="C:\Program Files\VstPlugins\Plugin.dll"
                  className="min-w-0 flex-1 rounded border border-[#252D3D] bg-[#11151E] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => dllFileRef.current?.click()}
                  title="Pilih file .dll dari disk"
                  className="inline-flex items-center gap-1 rounded border border-[#252D3D] bg-[#171C28] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Pilih .dll
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={dllParams}
                onChange={(e) => setDllParams(e.target.value)}
                placeholder="Parameter APO opsional (cth: Thresh -3.0 Out -0.3)"
                className="min-w-0 flex-1 rounded border border-[#252D3D] bg-[#11151E] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Daftarkan VST2
              </button>
            </div>
          </form>

          {externalVsts.length === 0 ? (
            <p className="text-center py-3 text-xs text-slate-500">
              Belum ada VST2 .dll Windows yang didaftarkan untuk ekspor Equalizer APO.
            </p>
          ) : (
            <div className="space-y-1.5">
              {externalVsts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded border border-[#1E2533] bg-[#0B0E15] px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">{item.name}</span>
                      <span className="font-mono text-[10px] text-cyan-400 shrink-0">
                        {item.enabled ? 'Diekspor' : 'Nonaktif'}
                      </span>
                    </div>
                    <p className="truncate font-mono text-[11px] text-slate-400">{item.dllPath}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleExternalVst(item.id)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                        item.enabled
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#252D3D] bg-[#171C28] text-slate-400'
                      }`}
                    >
                      {item.enabled ? 'Aktif' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveExternalVst(item.id)}
                      aria-label={`Hapus ${item.name}`}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
