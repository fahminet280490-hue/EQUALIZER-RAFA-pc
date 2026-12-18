import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Power, SlidersHorizontal, Volume2 } from 'lucide-react';
import { dspEngine } from './audio/dspEngine';
import { ApoExportModal } from './components/ApoExportModal';
import { AudioSourcePanel } from './components/AudioSourcePanel';
import { DspLimiterRack } from './components/DspLimiterRack';
import { EqFaderBank } from './components/EqFaderBank';
import { InteractiveEqGraph } from './components/InteractiveEqGraph';
import { PresetManagerPanel } from './components/PresetManagerPanel';
import { SetupExeModal } from './components/SetupExeModal';
import { VstPluginRack } from './components/VstPluginRack';
import { WindowsOutputPanel } from './components/WindowsOutputPanel';
import { BUILT_IN_PRESETS, DEFAULT_LIMITER, generateEqualizerApoConfig } from './data/presets';
import { createVstInstance, VST_PLUGIN_CATALOG } from './data/vstCatalog';
import {
  AudioDeviceOption,
  AudioSourceType,
  BuiltinVstType,
  EqPreset,
  ExternalVstEntry,
  LimiterSettings,
  OutputControlSettings,
  VstPluginInstance,
} from './types/audio';

const STORAGE_PRESETS_KEY = 'winaudio_eq30_custom_presets_v1';
const STORAGE_STATE_KEY = 'winaudio_eq30_state_v1';
const STORAGE_VST_KEY = 'winaudio_eq15_vst_rack_v1';

interface DspSlotState {
  bands: number[];
  preampDb: number;
  qFactor: number;
  limiter: LimiterSettings;
  presetId: string | null;
}

const INITIAL_SLOT: DspSlotState = {
  bands: [...BUILT_IN_PRESETS[0].bands],
  preampDb: BUILT_IN_PRESETS[0].preampDb,
  qFactor: BUILT_IN_PRESETS[0].qFactor,
  limiter: { ...BUILT_IN_PRESETS[0].limiter },
  presetId: BUILT_IN_PRESETS[0].id,
};

const INITIAL_OUTPUT: OutputControlSettings = {
  masterVolume: 82,
  muted: false,
  balance: 0,
  stereoWidth: 100,
  monoSum: false,
  swapChannels: false,
  selectedDeviceId: 'default',
};

function normalizeBandsTo30(rawBands: unknown): number[] {
  if (!Array.isArray(rawBands)) return new Array(30).fill(0);
  if (rawBands.length === 30) {
    return rawBands.map((v) => Math.max(-15, Math.min(15, Number(v) || 0)));
  }
  if (rawBands.length === 15) {
    // Smooth linear interpolation from 15-band to 30-band
    const out: number[] = [];
    for (let i = 0; i < 30; i++) {
      const pos = (i / 29) * 14;
      const lo = Math.floor(pos);
      const hi = Math.min(14, lo + 1);
      const frac = pos - lo;
      const val = (Number(rawBands[lo]) || 0) * (1 - frac) + (Number(rawBands[hi]) || 0) * frac;
      out.push(Math.round(Math.max(-15, Math.min(15, val)) * 10) / 10);
    }
    return out;
  }
  return new Array(30).fill(0);
}

function loadSavedCustomPresets(): EqPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p: EqPreset) => ({ ...p, bands: normalizeBandsTo30(p.bands) }));
  } catch {
    return [];
  }
}

function loadSavedState(): { slotA: DspSlotState; output: OutputControlSettings } | null {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.slotA) {
      parsed.slotA.bands = normalizeBandsTo30(parsed.slotA.bands);
    }
    return parsed;
  } catch {
    return null;
  }
}

function loadSavedVstState(): {
  plugins: VstPluginInstance[];
  rackBypassed: boolean;
  externalVsts: ExternalVstEntry[];
} {
  try {
    const raw = localStorage.getItem(STORAGE_VST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.plugins)) {
        return {
          plugins: parsed.plugins,
          rackBypassed: Boolean(parsed.rackBypassed),
          externalVsts: Array.isArray(parsed.externalVsts) ? parsed.externalVsts : [],
        };
      }
    }
  } catch {
    // Ignore
  }
  return {
    plugins: [
      { ...createVstInstance('tube_saturator'), enabled: false },
      { ...createVstInstance('studio_reverb'), enabled: false },
    ],
    rackBypassed: false,
    externalVsts: [],
  };
}

export default function App() {
  const saved = useMemo(() => loadSavedState(), []);
  const savedVst = useMemo(() => loadSavedVstState(), []);
  const [customPresets, setCustomPresets] = useState<EqPreset[]>(() => loadSavedCustomPresets());
  const allPresets = useMemo(() => [...BUILT_IN_PRESETS, ...customPresets], [customPresets]);

  const [abSlot, setAbSlot] = useState<'A' | 'B'>('A');
  const [slotA, setSlotA] = useState<DspSlotState>(() => saved?.slotA ?? INITIAL_SLOT);
  const [slotB, setSlotB] = useState<DspSlotState>(() => ({
    ...BUILT_IN_PRESETS[1],
    bands: [...BUILT_IN_PRESETS[1].bands],
    limiter: { ...BUILT_IN_PRESETS[1].limiter },
    presetId: BUILT_IN_PRESETS[1].id,
  }));

  const currentSlot = abSlot === 'A' ? slotA : slotB;
  const setCurrentSlot = useCallback(
    (updater: (prev: DspSlotState) => DspSlotState) => {
      if (abSlot === 'A') setSlotA(updater);
      else setSlotB(updater);
    },
    [abSlot]
  );

  const [outputSettings, setOutputSettings] = useState<OutputControlSettings>(
    () => saved?.output ?? INITIAL_OUTPUT
  );
  const [eqBypassed, setEqBypassed] = useState(false);
  const [showPreSpectrum, setShowPreSpectrum] = useState(true);
  const [showPostSpectrum, setShowPostSpectrum] = useState(true);
  const [activeBandIndex, setActiveBandIndex] = useState<number | null>(null);

  // VST Plugin Rack state
  const [vstPlugins, setVstPlugins] = useState<VstPluginInstance[]>(() => savedVst.plugins);
  const [vstRackBypassed, setVstRackBypassed] = useState<boolean>(() => savedVst.rackBypassed);
  const [externalVsts, setExternalVsts] = useState<ExternalVstEntry[]>(() => savedVst.externalVsts);

  // Audio Engine & Source state
  const [activeSource, setActiveSource] = useState<AudioSourceType>('synth_pad');
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);

  // Windows Output Device enumeration
  const [devices, setDevices] = useState<AudioDeviceOption[]>([]);
  const [deviceStatusMsg, setDeviceStatusMsg] = useState<string | null>(null);

  // Export Modal & Toast
  const [apoModalOpen, setApoModalOpen] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Sync DSP parameters with Web Audio engine
  useEffect(() => {
    dspEngine.setEqParameters(currentSlot.bands, currentSlot.preampDb, currentSlot.qFactor, eqBypassed);
  }, [currentSlot.bands, currentSlot.preampDb, currentSlot.qFactor, eqBypassed]);

  useEffect(() => {
    dspEngine.setLimiterSettings(currentSlot.limiter);
  }, [currentSlot.limiter]);

  useEffect(() => {
    dspEngine.setOutputSettings(outputSettings);
  }, [outputSettings]);

  useEffect(() => {
    dspEngine.setVstChain(vstPlugins, vstRackBypassed);
  }, [vstPlugins, vstRackBypassed]);

  // Persist custom presets & console state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // Ignore storage quota errors
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify({ slotA, output: outputSettings }));
    } catch {
      // Ignore
    }
  }, [slotA, outputSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_VST_KEY,
        JSON.stringify({ plugins: vstPlugins, rackBypassed: vstRackBypassed, externalVsts })
      );
    } catch {
      // Ignore
    }
  }, [vstPlugins, vstRackBypassed, externalVsts]);

  // Enumerate Windows audio output devices
  const refreshDevices = useCallback(async (requestPermission = false) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      setDeviceStatusMsg('Browser tidak mendukung enumerasi perangkat audio.');
      return;
    }

    if (requestPermission) {
      try {
        const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        tempStream.getTracks().forEach((t) => t.stop());
      } catch {
        setDeviceStatusMsg('Izin audio ditolak — menampilkan perangkat default Windows.');
      }
    }

    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outputs = list
        .filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Perangkat Output Windows #${idx + 1}`,
          kind: d.kind,
        }));
      setDevices(outputs);
      if (outputs.length > 0 && outputs.every((d) => d.label.startsWith('Perangkat Output'))) {
        setDeviceStatusMsg('Klik "Deteksi" untuk membaca nama driver speaker/headphone Windows.');
      } else if (outputs.length > 0) {
        setDeviceStatusMsg(`${outputs.length} perangkat output Windows terdeteksi.`);
      } else {
        setDeviceStatusMsg('Menggunakan perangkat pemutaran default Windows.');
      }
    } catch {
      setDeviceStatusMsg('Gagal membaca daftar perangkat audio.');
    }
  }, []);

  useEffect(() => {
    void refreshDevices(false);
    if (navigator.mediaDevices?.addEventListener) {
      const handler = () => void refreshDevices(false);
      navigator.mediaDevices.addEventListener('devicechange', handler);
      return () => navigator.mediaDevices.removeEventListener('devicechange', handler);
    }
  }, [refreshDevices]);

  // Determine whether current EQ deviates from active preset
  const activePreset = useMemo(
    () => allPresets.find((p) => p.id === currentSlot.presetId) ?? null,
    [allPresets, currentSlot.presetId]
  );

  const isModified = useMemo(() => {
    if (!activePreset) return true;
    const bandsDiff = activePreset.bands.some((b, idx) => Math.abs(b - currentSlot.bands[idx]) > 0.05);
    return (
      bandsDiff ||
      Math.abs(activePreset.preampDb - currentSlot.preampDb) > 0.05 ||
      Math.abs(activePreset.qFactor - currentSlot.qFactor) > 0.05
    );
  }, [activePreset, currentSlot]);

  // Handlers
  const handleBandChange = useCallback(
    (index: number, gainDb: number) => {
      setCurrentSlot((prev) => {
        const nextBands = [...prev.bands];
        nextBands[index] = gainDb;
        return { ...prev, bands: nextBands };
      });
    },
    [setCurrentSlot]
  );

  const handleSelectPreset = useCallback(
    (preset: EqPreset) => {
      setCurrentSlot(() => ({
        bands: [...preset.bands],
        preampDb: preset.preampDb,
        qFactor: preset.qFactor,
        limiter: { ...preset.limiter },
        presetId: preset.id,
      }));
      if (typeof preset.stereoWidth === 'number') {
        setOutputSettings((prev) => ({ ...prev, stereoWidth: preset.stereoWidth! }));
      }
      setEqBypassed(false);
      showToast(`Preset "${preset.name}" diterapkan`);
    },
    [setCurrentSlot, showToast]
  );

  const handleSavePreset = useCallback(
    (name: string) => {
      const newPreset: EqPreset = {
        id: `custom-${Date.now()}`,
        name,
        category: 'custom',
        description: `Preamp ${currentSlot.preampDb.toFixed(1)} dB · Q ${currentSlot.qFactor.toFixed(1)} · Limiter ${currentSlot.limiter.threshold.toFixed(1)} dB`,
        preampDb: currentSlot.preampDb,
        qFactor: currentSlot.qFactor,
        bands: [...currentSlot.bands],
        limiter: { ...currentSlot.limiter },
        stereoWidth: outputSettings.stereoWidth,
        updatedAt: Date.now(),
      };
      setCustomPresets((prev) => [newPreset, ...prev]);
      setCurrentSlot((prev) => ({ ...prev, presetId: newPreset.id }));
      showToast(`Preset "${name}" disimpan`);
    },
    [currentSlot, outputSettings.stereoWidth, setCurrentSlot, showToast]
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      setCustomPresets((prev) => prev.filter((p) => p.id !== id));
      if (currentSlot.presetId === id) {
        setCurrentSlot((prev) => ({ ...prev, presetId: null }));
      }
      showToast('Preset kustom dihapus');
    },
    [currentSlot.presetId, setCurrentSlot, showToast]
  );

  const handleResetFlat = useCallback(() => {
    setCurrentSlot((prev) => ({
      ...prev,
      bands: new Array(30).fill(0),
      preampDb: 0,
      qFactor: 4.0,
      presetId: 'flat-reference',
    }));
    showToast('EQ 30-band direset ke Flat (0.0 dB)');
  }, [setCurrentSlot, showToast]);

  const handleSourceAction = useCallback(
    async (
      source: AudioSourceType,
      fileUrl?: string,
      fileName?: string,
      captureMode?: 'mic' | 'system'
    ) => {
      setSourceError(null);
      try {
        if (source === 'file' && fileUrl) {
          await dspEngine.loadAndPlayFile(fileUrl);
          setLoadedFileName(fileName ?? 'Audio File');
          setActiveSource('file');
          setIsPlaying(true);
        } else if (source === 'capture') {
          await dspEngine.startCaptureSource(captureMode ?? 'system');
          setActiveSource('capture');
          setIsPlaying(true);
        } else if (source !== 'file') {
          await dspEngine.startTestSignal(source);
          setActiveSource(source);
          setIsPlaying(true);
        }
        // Re-apply output device routing if non-default was selected
        if (outputSettings.selectedDeviceId !== 'default') {
          await dspEngine.routeOutputDevice(outputSettings.selectedDeviceId);
        }
      } catch (err) {
        setIsPlaying(false);
        setSourceError((err as Error).message || 'Gagal memulai sumber audio.');
      }
    },
    [outputSettings.selectedDeviceId]
  );

  const handleStopAudio = useCallback(() => {
    dspEngine.stopAllSources();
    setIsPlaying(false);
  }, []);

  const handleToggleFile = useCallback(async () => {
    const playing = await dspEngine.toggleFilePlayback();
    setIsPlaying(playing);
  }, []);

  const handlePrimaryEngineToggle = async () => {
    if (isPlaying) {
      handleStopAudio();
    } else {
      await handleSourceAction(activeSource === 'file' || activeSource === 'capture' ? 'synth_pad' : activeSource);
    }
  };

  const handleExportJson = () => {
    const payload = {
      name: activePreset?.name ?? 'Custom WinAudio EQ-30',
      preampDb: currentSlot.preampDb,
      qFactor: currentSlot.qFactor,
      bands: currentSlot.bands,
      limiter: currentSlot.limiter,
      stereoWidth: outputSettings.stereoWidth,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `winaudio-eq30-${(activePreset?.name ?? 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Preset JSON 30-band diekspor');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.bands) || (parsed.bands.length !== 30 && parsed.bands.length !== 15)) {
        throw new Error('Format JSON harus memiliki 30 band EQ (atau 15 band untuk konversi otomatis).');
      }
      const imported: EqPreset = {
        id: `custom-${Date.now()}`,
        name: String(parsed.name || file.name.replace(/\.json$/i, '')),
        category: 'custom',
        description: 'Preset hasil impor JSON (30-Band)',
        preampDb: Number(parsed.preampDb ?? 0),
        qFactor: Number(parsed.qFactor ?? 4.0),
        bands: normalizeBandsTo30(parsed.bands),
        limiter: { ...DEFAULT_LIMITER, ...(parsed.limiter ?? {}) },
        stereoWidth: typeof parsed.stereoWidth === 'number' ? parsed.stereoWidth : 100,
        updatedAt: Date.now(),
      };
      setCustomPresets((prev) => [imported, ...prev]);
      handleSelectPreset(imported);
    } catch (err) {
      setSourceError((err as Error).message || 'File JSON preset tidak valid.');
    }
  };

  // VST Rack handlers
  const handleAddVstPlugin = useCallback(
    (type: BuiltinVstType) => {
      if (vstPlugins.length >= 6) {
        showToast('Maksimal 6 modul VST dalam rantai sinyal');
        return;
      }
      const next = createVstInstance(type);
      setVstPlugins((prev) => [...prev, next]);
      showToast(`Plugin "${next.name}" ditambahkan ke rack`);
    },
    [showToast, vstPlugins.length]
  );

  const handleToggleVstPlugin = useCallback((instanceId: string) => {
    setVstPlugins((prev) =>
      prev.map((p) => (p.instanceId === instanceId ? { ...p, enabled: !p.enabled } : p))
    );
  }, []);

  const handleRemoveVstPlugin = useCallback((instanceId: string) => {
    setVstPlugins((prev) => prev.filter((p) => p.instanceId !== instanceId));
  }, []);

  const handleMoveVstPlugin = useCallback((instanceId: string, direction: -1 | 1) => {
    setVstPlugins((prev) => {
      const idx = prev.findIndex((p) => p.instanceId === instanceId);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const handleUpdateVstParam = useCallback((instanceId: string, key: string, value: number) => {
    setVstPlugins((prev) =>
      prev.map((p) =>
        p.instanceId === instanceId ? { ...p, params: { ...p.params, [key]: value } } : p
      )
    );
  }, []);

  const handleResetVstParams = useCallback((instanceId: string) => {
    setVstPlugins((prev) =>
      prev.map((p) => {
        if (p.instanceId !== instanceId) return p;
        const schema = VST_PLUGIN_CATALOG.find((c) => c.type === p.type);
        if (!schema) return p;
        const defaults: Record<string, number> = {};
        schema.params.forEach((param) => {
          defaults[param.key] = param.defaultValue;
        });
        return { ...p, params: defaults };
      })
    );
  }, []);

  const handleAddExternalVst = useCallback(
    (entry: Omit<ExternalVstEntry, 'id'>) => {
      const created: ExternalVstEntry = {
        ...entry,
        id: `ext-vst-${Date.now()}`,
      };
      setExternalVsts((prev) => [...prev, created]);
      showToast(`VST2 "${created.name}" ditambahkan ke ekspor Equalizer APO`);
    },
    [showToast]
  );

  const handleToggleExternalVst = useCallback((id: string) => {
    setExternalVsts((prev) =>
      prev.map((v) => (v.id === id ? { ...v, enabled: !v.enabled } : v))
    );
  }, []);

  const handleRemoveExternalVst = useCallback((id: string) => {
    setExternalVsts((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const apoConfigText = useMemo(
    () =>
      generateEqualizerApoConfig(
        activePreset?.name ?? 'Custom EQ-15',
        currentSlot.preampDb,
        currentSlot.bands,
        currentSlot.limiter,
        vstPlugins,
        externalVsts
      ),
    [activePreset?.name, currentSlot.bands, currentSlot.limiter, currentSlot.preampDb, vstPlugins, externalVsts]
  );

  // Global drag-and-drop audio file handler
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      const url = URL.createObjectURL(file);
      await handleSourceAction('file', url, file.name);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => void handleDrop(e)}
      className="min-h-screen bg-[#090B10] text-slate-100 flex flex-col"
    >
      {/* Top Window Bar — Strict 3-Zone Contract */}
      <header className="border-b border-[#1C2230] bg-[#0D1017] px-5 py-3">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a href="#top" className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            WinAudio EQ-15 DSP
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
            <a href="#output-windows" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              Output Windows
            </a>
            <a href="#equalizer-30" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              Grafis EQ-30
            </a>
            <a href="#vst-plugin" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              VST Plugin
            </a>
            <a href="#dsp-limiter" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              DSP Limiter
            </a>
            <button
              type="button"
              onClick={() => setSetupModalOpen(true)}
              className="hover:text-amber-300 text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Setup .exe
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void handlePrimaryEngineToggle()}
              className={`inline-flex items-center gap-2 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {isPlaying ? 'Audio Engine Aktif' : 'Mulai Uji Audio'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Console Workspace */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-5">
        <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_295px] gap-4 items-start">
          {/* LEFT RAIL: Windows Audio Output + Audio Presets */}
          <div className="space-y-4">
            <div id="output-windows">
              <WindowsOutputPanel
                settings={outputSettings}
                devices={devices}
                deviceStatusMsg={deviceStatusMsg}
                onChange={setOutputSettings}
                onRefreshDevices={(req) => void refreshDevices(req)}
              />
            </div>

            <div id="preset-audio">
              <PresetManagerPanel
                presets={allPresets}
                activePresetId={currentSlot.presetId}
                isModified={isModified}
                abSlot={abSlot}
                onSelectPreset={handleSelectPreset}
                onSavePreset={handleSavePreset}
                onDeletePreset={handleDeletePreset}
                onResetFlat={handleResetFlat}
                onSwitchAb={(slot) => {
                  setAbSlot(slot);
                  showToast(`Beralih ke Memori Kurva ${slot}`);
                }}
                onExportJson={handleExportJson}
                onImportJson={(f) => void handleImportJson(f)}
                onOpenApoModal={() => setApoModalOpen(true)}
              />
            </div>
          </div>

          {/* CENTER STAGE: Interactive EQ-30 Graph + 30-Band Fader Bank + Audio Source */}
          <div id="equalizer-30" className="space-y-4 min-w-0">
            <section className="rounded-md border border-[#1E2533] bg-[#11151E] p-4 space-y-3.5">
              {/* EQ Console Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SlidersHorizontal className="h-4 w-4 text-amber-400 shrink-0" />
                  <h1 className="text-sm font-semibold text-slate-100 truncate">
                    Equalizer Grafis 30-Band (25 Hz – 20 kHz)
                  </h1>
                  <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
                    {activePreset ? `· ${activePreset.name}` : '· Kurva Kustom'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Spectrum Overlay Toggles */}
                  <div className="flex items-center rounded border border-[#252D3D] bg-[#0B0E15] p-0.5">
                    <button
                      type="button"
                      onClick={() => setShowPreSpectrum((v) => !v)}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        showPreSpectrum ? 'bg-[#1D2434] text-slate-200' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      Spektrum Pre
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPostSpectrum((v) => !v)}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        showPostSpectrum ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      Spektrum Post
                    </button>
                  </div>

                  {/* EQ Bypass Toggle */}
                  <button
                    type="button"
                    onClick={() => setEqBypassed((b) => !b)}
                    className={`rounded border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      eqBypassed
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                        : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {eqBypassed ? 'EQ Bypass' : 'EQ Aktif'}
                  </button>
                </div>
              </div>

              {/* Pre-Amp & Q-Factor Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded border border-[#1C2230] bg-[#0B0E15] px-3.5 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 whitespace-nowrap w-20">Pre-Amp</span>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.5}
                    value={currentSlot.preampDb}
                    onChange={(e) =>
                      setCurrentSlot((prev) => ({ ...prev, preampDb: Number(e.target.value) }))
                    }
                    className="studio-slider flex-1"
                    aria-label="Pre-Amp Gain"
                  />
                  <button
                    type="button"
                    onClick={() => setCurrentSlot((prev) => ({ ...prev, preampDb: 0 }))}
                    title="Klik untuk reset Pre-Amp ke 0.0 dB"
                    className="w-16 text-right font-mono text-xs tabular-nums text-amber-400 hover:text-amber-300 shrink-0"
                  >
                    {currentSlot.preampDb > 0 ? `+${currentSlot.preampDb.toFixed(1)}` : currentSlot.preampDb.toFixed(1)} dB
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 whitespace-nowrap w-24">Bandwidth (Q)</span>
                  <input
                    type="range"
                    min={0.7}
                    max={6.5}
                    step={0.1}
                    value={currentSlot.qFactor}
                    onChange={(e) =>
                      setCurrentSlot((prev) => ({ ...prev, qFactor: Number(e.target.value) }))
                    }
                    className="studio-slider flex-1"
                    aria-label="EQ Q Factor"
                  />
                  <button
                    type="button"
                    onClick={() => setCurrentSlot((prev) => ({ ...prev, qFactor: 4.0 }))}
                    title="Klik untuk reset Q ke 4.0 (1/3 Oktav)"
                    className="w-12 text-right font-mono text-xs tabular-nums text-cyan-400 hover:text-cyan-300 shrink-0"
                  >
                    {currentSlot.qFactor.toFixed(1)}
                  </button>
                </div>
              </div>

              {/* Interactive Graphic EQ + Real-Time FFT Spectrum */}
              <InteractiveEqGraph
                bands={currentSlot.bands}
                preampDb={currentSlot.preampDb}
                qFactor={currentSlot.qFactor}
                eqBypassed={eqBypassed}
                showPreSpectrum={showPreSpectrum}
                showPostSpectrum={showPostSpectrum}
                activeBandIndex={activeBandIndex}
                onActiveBandChange={setActiveBandIndex}
                onBandChange={handleBandChange}
              />

              {/* 15-Band Precision Fader Bank */}
              <EqFaderBank
                bands={currentSlot.bands}
                eqBypassed={eqBypassed}
                activeBandIndex={activeBandIndex}
                onActiveBandChange={setActiveBandIndex}
                onBandChange={handleBandChange}
              />
            </section>

            {/* VST Plugin Rack */}
            <VstPluginRack
              plugins={vstPlugins}
              rackBypassed={vstRackBypassed}
              externalVsts={externalVsts}
              onToggleRackBypass={() => setVstRackBypassed((b) => !b)}
              onAddPlugin={handleAddVstPlugin}
              onTogglePlugin={handleToggleVstPlugin}
              onRemovePlugin={handleRemoveVstPlugin}
              onMovePlugin={handleMoveVstPlugin}
              onUpdateParam={handleUpdateVstParam}
              onResetPluginParams={handleResetVstParams}
              onAddExternalVst={handleAddExternalVst}
              onToggleExternalVst={handleToggleExternalVst}
              onRemoveExternalVst={handleRemoveExternalVst}
            />

            {/* Audio Source & File Player Section */}
            <AudioSourcePanel
              activeSource={activeSource}
              isPlaying={isPlaying}
              onSourceAction={handleSourceAction}
              onStop={handleStopAudio}
              onToggleFile={handleToggleFile}
              loadedFileName={loadedFileName}
              sourceError={sourceError}
            />
          </div>

          {/* RIGHT RAIL: DSP Limiter & Live Stereo Metering */}
          <div id="dsp-limiter">
            <DspLimiterRack
              settings={currentSlot.limiter}
              onChange={(nextLimiter) =>
                setCurrentSlot((prev) => ({ ...prev, limiter: nextLimiter }))
              }
            />
          </div>
        </div>
      </main>

      {/* Equalizer APO Windows Export Modal */}
      <ApoExportModal
        open={apoModalOpen}
        configText={apoConfigText}
        presetName={activePreset?.name ?? 'Custom-EQ15'}
        onClose={() => setApoModalOpen(false)}
      />

      {/* Setup .exe (C# .NET 8 / Electron) Builder Modal */}
      <SetupExeModal open={setupModalOpen} onClose={() => setSetupModalOpen(false)} />

      {/* File Drop Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#090B10]/85 border-2 border-dashed border-amber-500">
          <div className="flex items-center gap-3 rounded-md border border-amber-500/40 bg-[#11151E] px-6 py-4 text-sm font-medium text-amber-300">
            <Volume2 className="h-5 w-5" />
            Lepaskan file audio (MP3, WAV, FLAC, OGG) untuk memproses melalui EQ-15 DSP
          </div>
        </div>
      )}

      {/* Brief Action Toast */}
      {toastMsg && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-50 rounded border border-[#252D3D] bg-[#11151E] px-3.5 py-2 text-xs font-medium text-slate-200 shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
