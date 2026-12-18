import React, { useEffect, useRef, useState } from 'react';
import { Activity, Disc3, Mic, MonitorSpeaker, Pause, Play, Square, Upload } from 'lucide-react';
import { dspEngine } from '../audio/dspEngine';
import { AudioSourceType } from '../types/audio';

interface AudioSourcePanelProps {
  activeSource: AudioSourceType;
  isPlaying: boolean;
  onSourceAction: (source: AudioSourceType, fileUrl?: string, fileName?: string, captureMode?: 'mic' | 'system') => Promise<void>;
  onStop: () => void;
  onToggleFile: () => Promise<void>;
  loadedFileName: string | null;
  sourceError: string | null;
}

const TEST_SIGNALS: { id: Exclude<AudioSourceType, 'file' | 'capture'>; label: string; desc: string }[] = [
  { id: 'synth_pad', label: 'Studio Pad', desc: 'Harmoni Stereo' },
  { id: 'sub_pulse', label: 'Sub & Kick', desc: 'Uji Limiter' },
  { id: 'pink_noise', label: 'Pink Noise', desc: 'Kalibrasi RTA' },
  { id: 'sweep', label: 'Freq Sweep', desc: '24Hz - 16kHz' },
];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const AudioSourcePanel: React.FC<AudioSourcePanelProps> = ({
  activeSource,
  isPlaying,
  onSourceAction,
  onStop,
  onToggleFile,
  loadedFileName,
  sourceError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState({ current: 0, duration: 0 });

  useEffect(() => {
    const id = window.setInterval(() => {
      const audio = dspEngine.getAudioElement();
      if (audio && activeSource === 'file') {
        setProgress({
          current: audio.currentTime || 0,
          duration: audio.duration || 0,
        });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [activeSource]);

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    await onSourceAction('file', url, file.name);
  };

  const handleSeek = (val: number) => {
    const audio = dspEngine.getAudioElement();
    if (audio && Number.isFinite(audio.duration)) {
      audio.currentTime = val;
      setProgress((prev) => ({ ...prev, current: val }));
    }
  };

  return (
    <section className="rounded-md border border-[#1E2533] bg-[#11151E] p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="h-4 w-4 text-cyan-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100 truncate">Sumber Audio & Pengujian</h2>
        </div>
        {isPlaying && (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop
          </button>
        )}
      </div>

      {/* Built-in Test Signal Generators */}
      <div className="grid grid-cols-2 gap-1.5">
        {TEST_SIGNALS.map((sig) => {
          const active = isPlaying && activeSource === sig.id;
          return (
            <button
              key={sig.id}
              type="button"
              onClick={() => (active ? onStop() : void onSourceAction(sig.id))}
              className={`flex flex-col items-start rounded border px-2.5 py-2 text-left transition-colors ${
                active
                  ? 'border-cyan-500/60 bg-cyan-500/12 text-cyan-200'
                  : 'border-[#252D3D] bg-[#171C28] text-slate-300 hover:border-slate-500'
              }`}
            >
              <span className="text-xs font-medium whitespace-nowrap">{sig.label}</span>
              <span className="text-[10px] text-slate-400 whitespace-nowrap">{sig.desc}</span>
            </button>
          );
        })}
      </div>

      {/* File Player & Windows Audio Capture */}
      <div className="space-y-2 pt-2 border-t border-[#1C2230]">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => void handleFilePick(e.target.files?.[0])}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center justify-center gap-1.5 rounded border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              activeSource === 'file'
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-[#252D3D] bg-[#171C28] text-slate-300 hover:border-slate-500'
            }`}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            Putar File
          </button>

          <button
            type="button"
            onClick={() => void onSourceAction('capture', undefined, undefined, 'system')}
            title="Tangkap audio sistem Windows atau tab browser"
            className={`inline-flex items-center justify-center gap-1.5 rounded border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              isPlaying && activeSource === 'capture'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-[#252D3D] bg-[#171C28] text-slate-300 hover:border-slate-500'
            }`}
          >
            <MonitorSpeaker className="h-3.5 w-3.5 shrink-0" />
            Audio Sistem
          </button>
        </div>

        <button
          type="button"
          onClick={() => void onSourceAction('capture', undefined, undefined, 'mic')}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-[#252D3D] bg-[#0E121B] px-2.5 py-1.5 text-xs text-slate-400 hover:border-slate-500 hover:text-slate-200 transition-colors whitespace-nowrap"
        >
          <Mic className="h-3.5 w-3.5 shrink-0" />
          Input Mikrofon / Line-In
        </button>

        {/* Loaded File Transport */}
        {loadedFileName && activeSource === 'file' && (
          <div className="rounded border border-[#222938] bg-[#0B0E15] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Disc3 className={`h-3.5 w-3.5 text-amber-400 shrink-0 ${isPlaying ? 'animate-spin' : ''}`} />
                <span className="truncate text-xs text-slate-200">{loadedFileName}</span>
              </div>
              <button
                type="button"
                onClick={() => void onToggleFile()}
                className="flex h-6 w-6 items-center justify-center rounded bg-amber-500 text-slate-950 hover:bg-amber-400 shrink-0"
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
              >
                {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tabular-nums text-slate-400">{formatTime(progress.current)}</span>
              <input
                type="range"
                min={0}
                max={progress.duration || 100}
                step={0.5}
                value={progress.current}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="studio-slider flex-1"
                aria-label="Seek Audio"
              />
              <span className="font-mono text-[10px] tabular-nums text-slate-400">{formatTime(progress.duration)}</span>
            </div>
          </div>
        )}

        {sourceError && (
          <p className="rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
            {sourceError}
          </p>
        )}
      </div>
    </section>
  );
};
