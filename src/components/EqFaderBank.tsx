import React, { useRef } from 'react';
import { EQ_FREQUENCY_LABELS } from '../types/audio';

interface EqFaderBankProps {
  bands: number[];
  eqBypassed: boolean;
  activeBandIndex: number | null;
  onActiveBandChange: (index: number | null) => void;
  onBandChange: (index: number, gainDb: number) => void;
}

const MIN_GAIN = -15;
const MAX_GAIN = 15;

export const EqFaderBank: React.FC<EqFaderBankProps> = ({
  bands,
  eqBypassed,
  activeBandIndex,
  onActiveBandChange,
  onBandChange,
}) => {
  const draggingIndexRef = useRef<number | null>(null);

  const updateFromPointer = (index: number, clientY: number, trackEl: HTMLDivElement, fine: boolean) => {
    const rect = trackEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const raw = MAX_GAIN - ratio * (MAX_GAIN - MIN_GAIN);
    const rounded = fine ? Math.round(raw * 10) / 10 : Math.round(raw * 2) / 2;
    onBandChange(index, Math.max(MIN_GAIN, Math.min(MAX_GAIN, rounded)));
  };

  return (
    <div className="rounded-md border border-[#1E2533] bg-[#0E121B] px-2.5 py-2.5">
      <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
        {/* Left dB Scale Column */}
        <div className="hidden sm:flex flex-col justify-between py-6 pr-1 text-right text-[9px] font-mono tabular-nums text-slate-500 select-none shrink-0">
          <span>+15</span>
          <span>+10</span>
          <span>+5</span>
          <span className="text-slate-300">0</span>
          <span>-5</span>
          <span>-10</span>
          <span>-15</span>
        </div>

        {/* 30 Vertical Hardware Fader Channels (1/3 Octave ISO) */}
        <div className="grid min-w-[660px] flex-1 grid-cols-[repeat(30,minmax(0,1fr))] gap-0.5">
          {EQ_FREQUENCY_LABELS.map((label, idx) => {
            const val = bands[idx] ?? 0;
            const isActive = activeBandIndex === idx;
            const pctFromTop = ((MAX_GAIN - val) / (MAX_GAIN - MIN_GAIN)) * 100;
            const zeroPct = 50;
            const fillTop = val >= 0 ? pctFromTop : zeroPct;
            const fillHeight = Math.abs(pctFromTop - zeroPct);

            return (
              <div
                key={label}
                onMouseEnter={() => onActiveBandChange(idx)}
                onMouseLeave={() => {
                  if (draggingIndexRef.current !== idx) onActiveBandChange(null);
                }}
                className={`flex flex-col items-center rounded py-1 transition-colors ${
                  isActive ? 'bg-[#171D2B]' : 'bg-transparent'
                }`}
              >
                {/* Numeric dB Readout */}
                <button
                  type="button"
                  title={`Band ${label} Hz — Klik ganda untuk reset ke 0.0 dB`}
                  onDoubleClick={() => onBandChange(idx, 0)}
                  className={`mb-1.5 w-full text-center font-mono text-[9px] tracking-tighter tabular-nums transition-colors ${
                    eqBypassed
                      ? 'text-slate-500'
                      : val > 0.05
                        ? 'text-amber-400'
                        : val < -0.05
                          ? 'text-cyan-400'
                          : 'text-slate-500'
                  }`}
                >
                  {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}
                </button>

                {/* Vertical Fader Rail */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={`Band ${label} Hz`}
                  aria-valuemin={MIN_GAIN}
                  aria-valuemax={MAX_GAIN}
                  aria-valuenow={val}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      onBandChange(idx, Math.min(MAX_GAIN, Math.round((val + 0.5) * 10) / 10));
                    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                      e.preventDefault();
                      onBandChange(idx, Math.max(MIN_GAIN, Math.round((val - 0.5) * 10) / 10));
                    } else if (e.key === '0' || e.key === 'Backspace') {
                      e.preventDefault();
                      onBandChange(idx, 0);
                    }
                  }}
                  onDoubleClick={() => onBandChange(idx, 0)}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    draggingIndexRef.current = idx;
                    onActiveBandChange(idx);
                    updateFromPointer(idx, e.clientY, e.currentTarget, e.shiftKey);
                  }}
                  onPointerMove={(e) => {
                    if (draggingIndexRef.current === idx) {
                      updateFromPointer(idx, e.clientY, e.currentTarget, e.shiftKey);
                    }
                  }}
                  onPointerUp={(e) => {
                    if (draggingIndexRef.current === idx) {
                      draggingIndexRef.current = null;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }
                  }}
                  className="relative h-36 w-full cursor-ns-resize touch-none flex justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 rounded"
                >
                  {/* Center 0 dB hairline tick */}
                  <div className="pointer-events-none absolute top-1/2 left-0.5 right-0.5 h-px bg-slate-600/60" />

                  {/* Groove Track */}
                  <div className="relative h-full w-1 rounded-full bg-[#090B10] border border-[#1E2533] overflow-hidden">
                    <div
                      style={{ top: `${fillTop}%`, height: `${fillHeight}%` }}
                      className={`absolute left-0 right-0 ${
                        eqBypassed
                          ? 'bg-slate-600'
                          : val >= 0
                            ? 'bg-amber-500/80'
                            : 'bg-cyan-500/80'
                      }`}
                    />
                  </div>

                  {/* Machined Fader Cap */}
                  <div
                    style={{ top: `calc(${pctFromTop}% - 6px)` }}
                    className={`pointer-events-none absolute h-3 w-4 rounded-[2px] border shadow-sm transition-transform ${
                      isActive
                        ? 'border-amber-300 bg-[#2A3347] scale-105'
                        : 'border-[#333E54] bg-[#1E2533]'
                    }`}
                  >
                    <div
                      className={`mx-auto mt-[4px] h-[2px] w-2.5 rounded-full ${
                        eqBypassed ? 'bg-slate-500' : val >= 0 ? 'bg-amber-400' : 'bg-cyan-400'
                      }`}
                    />
                  </div>
                </div>

                {/* Frequency Label */}
                <span
                  className={`mt-1.5 font-mono text-[8.5px] tracking-tighter tabular-nums ${
                    isActive ? 'text-amber-400 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
