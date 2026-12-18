import React from 'react';
import { Headphones, RefreshCw, Speaker, Volume2, VolumeX } from 'lucide-react';
import { AudioDeviceOption, OutputControlSettings } from '../types/audio';

interface WindowsOutputPanelProps {
  settings: OutputControlSettings;
  devices: AudioDeviceOption[];
  deviceStatusMsg: string | null;
  onChange: (next: OutputControlSettings) => void;
  onRefreshDevices: (requestPermission?: boolean) => void;
}

function volumeToDbLabel(pct: number, muted: boolean): string {
  if (muted || pct <= 0) return '-∞ dB';
  const lin = Math.pow(pct / 100, 1.8);
  const db = 20 * Math.log10(lin);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export const WindowsOutputPanel: React.FC<WindowsOutputPanelProps> = ({
  settings,
  devices,
  deviceStatusMsg,
  onChange,
  onRefreshDevices,
}) => {
  const update = <K extends keyof OutputControlSettings>(key: K, value: OutputControlSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <section className="rounded-md border border-[#1E2533] bg-[#11151E] p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Speaker className="h-4 w-4 text-amber-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100 truncate">Output Audio Windows</h2>
        </div>
        <button
          type="button"
          onClick={() => onRefreshDevices(true)}
          title="Deteksi ulang perangkat audio Windows"
          className="inline-flex items-center gap-1.5 rounded border border-[#252D3D] bg-[#171C28] px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3 w-3" />
          Deteksi
        </button>
      </div>

      {/* Windows Audio Output Device Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <label htmlFor="win-output-device">Perangkat Output</label>
          <span className="font-mono text-[11px] text-slate-500">WASAPI / Sink</span>
        </div>
        <div className="relative">
          <select
            id="win-output-device"
            value={settings.selectedDeviceId}
            onChange={(e) => update('selectedDeviceId', e.target.value)}
            className="w-full appearance-none rounded border border-[#252D3D] bg-[#0B0E15] px-3 py-2 pr-8 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="default">Default Windows Playback Device</option>
            {devices.map((dev) => (
              <option key={dev.deviceId} value={dev.deviceId}>
                {dev.label}
              </option>
            ))}
          </select>
          <Headphones className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
        </div>
        {deviceStatusMsg && (
          <p className="text-[11px] leading-snug text-slate-400">{deviceStatusMsg}</p>
        )}
      </div>

      {/* Master Output Volume & Mute */}
      <div className="space-y-2 pt-1 border-t border-[#1C2230]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-300">Volume Utama</span>
          <span className="font-mono text-xs tabular-nums text-amber-400">
            {settings.muted ? 'MUTE' : `${settings.masterVolume}%`} · {volumeToDbLabel(settings.masterVolume, settings.muted)}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => update('muted', !settings.muted)}
            aria-label={settings.muted ? 'Bunyikan Audio' : 'Bisukan Audio'}
            className={`flex h-8 w-8 items-center justify-center rounded border transition-colors shrink-0 ${
              settings.muted
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-400'
                : 'border-[#252D3D] bg-[#171C28] text-slate-300 hover:text-white'
            }`}
          >
            {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={settings.masterVolume}
            onChange={(e) => update('masterVolume', Number(e.target.value))}
            className="studio-slider flex-1"
            aria-label="Master Volume"
          />
        </div>
      </div>

      {/* Stereo Width & L/R Balance */}
      <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#1C2230]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Lebar Stereo</span>
            <button
              type="button"
              onClick={() => update('stereoWidth', 100)}
              title="Klik untuk reset ke 100%"
              className="font-mono tabular-nums text-cyan-400 hover:text-cyan-300"
            >
              {settings.monoSum ? '0%' : `${settings.stereoWidth}%`}
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            disabled={settings.monoSum}
            value={settings.monoSum ? 0 : settings.stereoWidth}
            onChange={(e) => update('stereoWidth', Number(e.target.value))}
            className="studio-slider w-full disabled:opacity-40"
            aria-label="Stereo Width"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Balance L/R</span>
            <button
              type="button"
              onClick={() => update('balance', 0)}
              title="Klik untuk reset ke Tengah (C)"
              className="font-mono tabular-nums text-slate-300 hover:text-white"
            >
              {settings.balance === 0 ? 'C' : settings.balance < 0 ? `L ${Math.abs(settings.balance)}` : `R ${settings.balance}`}
            </button>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={2}
            value={settings.balance}
            onChange={(e) => update('balance', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="Balance Kiri Kanan"
          />
        </div>
      </div>

      {/* Mono Sum & Channel Swap */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => update('monoSum', !settings.monoSum)}
          className={`rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            settings.monoSum
              ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
              : 'border-[#252D3D] bg-[#171C28] text-slate-400 hover:text-slate-200'
          }`}
        >
          Mono Sum
        </button>
        <button
          type="button"
          onClick={() => update('swapChannels', !settings.swapChannels)}
          className={`rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            settings.swapChannels
              ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
              : 'border-[#252D3D] bg-[#171C28] text-slate-400 hover:text-slate-200'
          }`}
        >
          Tukar L / R
        </button>
      </div>
    </section>
  );
};
