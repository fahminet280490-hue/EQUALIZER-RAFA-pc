import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { dspEngine } from '../audio/dspEngine';
import { LimiterSettings, TelemetrySnapshot } from '../types/audio';

interface DspLimiterRackProps {
  settings: LimiterSettings;
  onChange: (next: LimiterSettings) => void;
}

function dbToMeterPct(db: number): number {
  // Range -60 dBFS to 0 dBFS
  const clamped = Math.max(-60, Math.min(0, db));
  return ((clamped + 60) / 60) * 100;
}

function grToMeterPct(grDb: number): number {
  // grDb is 0 down to -24 dB
  const abs = Math.max(0, Math.min(24, Math.abs(grDb)));
  return (abs / 24) * 100;
}

export const DspLimiterRack: React.FC<DspLimiterRackProps> = ({ settings, onChange }) => {
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() => dspEngine.getTelemetry());
  const [lowLatency, setLowLatency] = useState<boolean>(() => dspEngine.getLowLatencyMode());
  const rafRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);

  useEffect(() => {
    const tick = (ts: number) => {
      // Update React UI at ~20fps (50ms) to avoid main-thread React churn while keeping meters responsive
      if (ts - lastUiSyncRef.current >= 48) {
        lastUiSyncRef.current = ts;
        if (dspEngine.getIsPlaying() || dspEngine.getIsInitialized()) {
          setTelemetry(dspEngine.getTelemetry());
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const toggleLowLatency = () => {
    const next = !lowLatency;
    setLowLatency(next);
    dspEngine.setLowLatencyMode(next);
  };

  const update = <K extends keyof LimiterSettings>(key: K, val: LimiterSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  // Compute SVG transfer curve points (-36 dB to 0 dB input)
  const buildTransferCurvePath = () => {
    const w = 240;
    const h = 88;
    const minDb = -36;
    const maxDb = 0;
    const pts: string[] = [];

    for (let i = 0; i <= 36; i++) {
      const inDb = minDb + i;
      let outDb = inDb;
      if (settings.enabled) {
        if (inDb > settings.threshold) {
          const over = inDb - settings.threshold;
          outDb = settings.threshold + over / settings.ratio;
        }
        outDb = Math.min(settings.ceiling, outDb);
      }
      const x = ((inDb - minDb) / (maxDb - minDb)) * w;
      const y = h - ((outDb - minDb) / (maxDb - minDb)) * h;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${Math.max(2, Math.min(h - 2, y)).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const threshPct = ((settings.threshold + 36) / 36) * 100;
  const ceilY = 88 - ((settings.ceiling + 36) / 36) * 88;

  return (
    <aside className="rounded-md border border-[#1E2533] bg-[#11151E] p-4 flex flex-col gap-4">
      {/* Header & Bypass */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {settings.enabled ? (
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-slate-500 shrink-0" />
          )}
          <h2 className="text-sm font-semibold text-slate-100 truncate">DSP Limiter</h2>
        </div>
        <button
          type="button"
          onClick={() => update('enabled', !settings.enabled)}
          className={`rounded border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            settings.enabled
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-[#252D3D] bg-[#171C28] text-slate-400 hover:text-slate-200'
          }`}
        >
          {settings.enabled ? 'Aktif' : 'Bypass'}
        </button>
      </div>

      {/* Live Stereo Peak/RMS & Gain Reduction Meters */}
      <div className="rounded border border-[#1C2230] bg-[#0B0E15] p-3 space-y-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Meter Output & Gain Reduction</span>
          <button
            type="button"
            onClick={() => dspEngine.resetClip()}
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
              telemetry.clipped
                ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                : 'border-[#222938] bg-[#11151E] text-slate-500 hover:text-slate-300'
            }`}
          >
            {telemetry.clipped ? 'CLIP! Reset' : 'OK · 0 dBFS'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 h-36 pt-1">
          {/* Left Channel Meter */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="relative flex-1 w-5 rounded-sm border border-[#1E2533] bg-[#07090E] overflow-hidden">
              {/* Peak bar */}
              <div
                style={{ height: `${dbToMeterPct(telemetry.leftPeakDb)}%` }}
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 opacity-35 transition-all duration-75"
              />
              {/* RMS bar */}
              <div
                style={{ height: `${dbToMeterPct(telemetry.leftRmsDb)}%` }}
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
              />
              {/* Peak Hold Line */}
              <div
                style={{ bottom: `${dbToMeterPct(telemetry.leftHoldDb)}%` }}
                className="absolute left-0 right-0 h-[2px] bg-slate-100"
              />
            </div>
            <div className="text-center leading-tight">
              <div className="font-mono text-[10px] text-slate-400">L</div>
              <div className="font-mono text-[10px] tabular-nums text-slate-300">
                {telemetry.leftHoldDb <= -70 ? '-∞' : telemetry.leftHoldDb.toFixed(1)}
              </div>
            </div>
          </div>

          {/* Right Channel Meter */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="relative flex-1 w-5 rounded-sm border border-[#1E2533] bg-[#07090E] overflow-hidden">
              <div
                style={{ height: `${dbToMeterPct(telemetry.rightPeakDb)}%` }}
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 opacity-35 transition-all duration-75"
              />
              <div
                style={{ height: `${dbToMeterPct(telemetry.rightRmsDb)}%` }}
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
              />
              <div
                style={{ bottom: `${dbToMeterPct(telemetry.rightHoldDb)}%` }}
                className="absolute left-0 right-0 h-[2px] bg-slate-100"
              />
            </div>
            <div className="text-center leading-tight">
              <div className="font-mono text-[10px] text-slate-400">R</div>
              <div className="font-mono text-[10px] tabular-nums text-slate-300">
                {telemetry.rightHoldDb <= -70 ? '-∞' : telemetry.rightHoldDb.toFixed(1)}
              </div>
            </div>
          </div>

          {/* Gain Reduction Meter (Drops from top) */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="relative flex-1 w-5 rounded-sm border border-[#1E2533] bg-[#07090E] overflow-hidden">
              <div
                style={{ height: `${grToMeterPct(telemetry.gainReductionDb)}%` }}
                className="absolute top-0 left-0 right-0 bg-amber-500 transition-all duration-75"
              />
            </div>
            <div className="text-center leading-tight">
              <div className="font-mono text-[10px] text-amber-400">GR</div>
              <div className="font-mono text-[10px] tabular-nums text-amber-300">
                {telemetry.gainReductionDb.toFixed(1)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Transfer Curve Mini Graph */}
      <div className="rounded border border-[#1C2230] bg-[#0B0E15] p-2.5 space-y-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Kurva Transfer Limiter</span>
          <span className="font-mono tabular-nums text-slate-300">{settings.ratio}:1</span>
        </div>
        <svg viewBox="0 0 240 88" className="w-full h-[88px] rounded bg-[#07090E] border border-[#181E2B]">
          {/* Diagonal 1:1 Unity line */}
          <line x1="0" y1="88" x2="240" y2="0" stroke="rgba(148,163,184,0.2)" strokeDasharray="3 3" strokeWidth="1" />
          {/* Threshold vertical line */}
          <line
            x1={`${threshPct}%`}
            y1="0"
            x2={`${threshPct}%`}
            y2="88"
            stroke="rgba(245,158,11,0.35)"
            strokeDasharray="2 2"
            strokeWidth="1"
          />
          {/* Ceiling horizontal line */}
          <line x1="0" y1={ceilY} x2="240" y2={ceilY} stroke="rgba(239,68,68,0.45)" strokeWidth="1" />
          {/* Transfer response path */}
          <path
            d={buildTransferCurvePath()}
            fill="none"
            stroke={settings.enabled ? '#F59E0B' : '#64748B'}
            strokeWidth="2"
          />
        </svg>
      </div>

      {/* Limiter Parameter Sliders */}
      <div className={`space-y-3 transition-opacity ${settings.enabled ? 'opacity-100' : 'opacity-50'}`}>
        {/* Threshold */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Threshold</span>
            <span className="font-mono tabular-nums text-amber-400">{settings.threshold.toFixed(1)} dB</span>
          </div>
          <input
            type="range"
            min={-24}
            max={0}
            step={0.5}
            value={settings.threshold}
            onChange={(e) => update('threshold', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="Limiter Threshold"
          />
        </div>

        {/* Ceiling */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Output Ceiling</span>
            <span className="font-mono tabular-nums text-rose-400">{settings.ceiling.toFixed(1)} dB</span>
          </div>
          <input
            type="range"
            min={-6}
            max={0}
            step={0.1}
            value={settings.ceiling}
            onChange={(e) => update('ceiling', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="Output Ceiling"
          />
        </div>

        {/* Release */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Release Time</span>
            <span className="font-mono tabular-nums text-cyan-400">{settings.release} ms</span>
          </div>
          <input
            type="range"
            min={15}
            max={1000}
            step={5}
            value={settings.release}
            onChange={(e) => update('release', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="Release Time"
          />
        </div>

        {/* Attack */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Attack Time</span>
            <span className="font-mono tabular-nums text-slate-300">{settings.attack.toFixed(1)} ms</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={50}
            step={0.5}
            value={settings.attack}
            onChange={(e) => update('attack', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="Attack Time"
          />
        </div>

        {/* Ratio Selector */}
        <div className="space-y-1.5">
          <span className="text-xs text-slate-300">Ratio Kompresi</span>
          <div className="grid grid-cols-4 gap-1">
            {[4, 8, 12, 20].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => update('ratio', r)}
                className={`rounded border py-1 font-mono text-[11px] transition-colors ${
                  settings.ratio === r
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-[#252D3D] bg-[#171C28] text-slate-400 hover:text-slate-200'
                }`}
              >
                {r === 20 ? '∞:1' : `${r}:1`}
              </button>
            ))}
          </div>
        </div>

        {/* Soft-Clip & Auto-Makeup */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => update('softClip', !settings.softClip)}
            className={`rounded border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              settings.softClip
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-[#252D3D] bg-[#171C28] text-slate-400 hover:text-slate-200'
            }`}
          >
            Soft-Clip
          </button>
          <button
            type="button"
            onClick={() => update('autoMakeup', !settings.autoMakeup)}
            className={`rounded border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              settings.autoMakeup
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                : 'border-[#252D3D] bg-[#171C28] text-slate-400 hover:text-slate-200'
            }`}
          >
            Auto-Makeup
          </button>
        </div>
      </div>

      {/* Hardware Engine Clock & Low-Latency Footer */}
      <div className="mt-auto pt-2 border-t border-[#1C2230] flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-slate-400">
        <span>{(telemetry.sampleRate / 1000).toFixed(1)} kHz</span>
        <button
          type="button"
          onClick={toggleLowLatency}
          title="Alihkan antara Mode Ultra-Low Latency (0ms oversample) dan Oversample 2x"
          className={`rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
            lowLatency
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          }`}
        >
          {lowLatency ? 'Low-Latency' : '2x Oversample'}
        </button>
        <span className="text-slate-300">
          {telemetry.latencyMs > 0 ? `${telemetry.latencyMs} ms` : 'Standby'}
        </span>
      </div>
    </aside>
  );
};
