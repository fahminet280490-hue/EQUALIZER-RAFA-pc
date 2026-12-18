import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dspEngine } from '../audio/dspEngine';
import { EQ_FREQUENCIES, EQ_FREQUENCY_LABELS } from '../types/audio';

interface InteractiveEqGraphProps {
  bands: number[];
  preampDb: number;
  qFactor: number;
  eqBypassed: boolean;
  showPreSpectrum: boolean;
  showPostSpectrum: boolean;
  activeBandIndex: number | null;
  onActiveBandChange: (index: number | null) => void;
  onBandChange: (index: number, gainDb: number) => void;
}

const MIN_FREQ = 19;
const MAX_FREQ = 24000;
const MIN_DB = -18;
const MAX_DB = 18;
const BAND_CLAMP = 15;
const PAD_LEFT = 42;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 28;

function freqToX(freq: number, plotWidth: number): number {
  const minLog = Math.log10(MIN_FREQ);
  const maxLog = Math.log10(MAX_FREQ);
  const ratio = (Math.log10(Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq))) - minLog) / (maxLog - minLog);
  return PAD_LEFT + ratio * plotWidth;
}

function xToFreq(x: number, plotWidth: number): number {
  const ratio = Math.max(0, Math.min(1, (x - PAD_LEFT) / plotWidth));
  const minLog = Math.log10(MIN_FREQ);
  const maxLog = Math.log10(MAX_FREQ);
  return Math.pow(10, minLog + ratio * (maxLog - minLog));
}

function dbToY(db: number, plotHeight: number): number {
  const clamped = Math.max(MIN_DB, Math.min(MAX_DB, db));
  const ratio = (MAX_DB - clamped) / (MAX_DB - MIN_DB);
  return PAD_TOP + ratio * plotHeight;
}

function yToDb(y: number, plotHeight: number): number {
  const ratio = Math.max(0, Math.min(1, (y - PAD_TOP) / plotHeight));
  return MAX_DB - ratio * (MAX_DB - MIN_DB);
}

export const InteractiveEqGraph: React.FC<InteractiveEqGraphProps> = ({
  bands,
  preampDb,
  qFactor,
  eqBypassed,
  showPreSpectrum,
  showPostSpectrum,
  activeBandIndex,
  onActiveBandChange,
  onBandChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 820, height: 290 });
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; freq: number; db: number; bandIdx: number | null } | null>(null);
  const dragModeRef = useRef<{ type: 'node' | 'draw'; bandIdx: number | null; startY: number; startDb: number } | null>(null);

  // Latest props in refs for 60fps requestAnimationFrame loop without recreating loop
  const propsRef = useRef({ bands, preampDb, qFactor, eqBypassed, showPreSpectrum, showPostSpectrum, activeBandIndex });
  propsRef.current = { bands, preampDb, qFactor, eqBypassed, showPreSpectrum, showPostSpectrum, activeBandIndex };

  const frequencyPoints = useMemo(() => {
    const count = 260;
    const buf = new ArrayBuffer(count * 4);
    const arr = new Float32Array(buf);
    const minLog = Math.log10(MIN_FREQ);
    const maxLog = Math.log10(MAX_FREQ);
    for (let i = 0; i < count; i++) {
      arr[i] = Math.pow(10, minLog + (i / (count - 1)) * (maxLog - minLog));
    }
    return arr;
  }, []);

  // Smoothed spectrum trail buffer
  const smoothedPostRef = useRef<Float32Array>(new Float32Array(260));
  const smoothedPreRef = useRef<Float32Array>(new Float32Array(260));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(360, Math.floor(entry.contentRect.width));
        const h = Math.max(230, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;

    const sampleSpectrumAtLogPoints = (spectrum: Uint8Array | null, target: Float32Array, sampleRate: number) => {
      if (!spectrum) {
        for (let i = 0; i < target.length; i++) {
          target[i] = target[i] * 0.88;
        }
        return;
      }
      const binCount = spectrum.length;
      const nyquist = sampleRate / 2;
      for (let i = 0; i < frequencyPoints.length; i++) {
        const f = frequencyPoints[i];
        const exactBin = (f / nyquist) * binCount;
        const idx0 = Math.max(0, Math.min(binCount - 1, Math.floor(exactBin)));
        const idx1 = Math.max(0, Math.min(binCount - 1, idx0 + 1));
        const frac = exactBin - idx0;
        const raw = (spectrum[idx0] * (1 - frac) + spectrum[idx1] * frac) / 255;
        // Smooth rise fast, fall gently
        if (raw > target[i]) {
          target[i] = target[i] * 0.45 + raw * 0.55;
        } else {
          target[i] = target[i] * 0.84 + raw * 0.16;
        }
      }
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      const width = size.width;
      const height = size.height;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const plotW = width - PAD_LEFT - PAD_RIGHT;
      const plotH = height - PAD_TOP - PAD_BOTTOM;
      const { bands: curBands, eqBypassed: bypassed, showPreSpectrum: showPre, showPostSpectrum: showPost, activeBandIndex: activeIdx } = propsRef.current;

      // 1. Background
      ctx.fillStyle = '#0B0E15';
      ctx.fillRect(0, 0, width, height);

      // Subtle inner plot tint
      ctx.fillStyle = '#0D111A';
      ctx.fillRect(PAD_LEFT, PAD_TOP, plotW, plotH);

      // 2. Horizontal dB grid lines
      const dbTicks = [15, 10, 5, 0, -5, -10, -15];
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      for (const db of dbTicks) {
        const y = Math.round(dbToY(db, plotH)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(PAD_LEFT, y);
        ctx.lineTo(PAD_LEFT + plotW, y);
        if (db === 0) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
        } else {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
          ctx.lineWidth = 1;
        }
        ctx.stroke();

        ctx.fillStyle = db === 0 ? '#CBD5E1' : '#64748B';
        ctx.fillText(db > 0 ? `+${db}` : `${db}`, PAD_LEFT - 8, y);
      }

      // 3. Vertical frequency grid lines (30 ISO 1/3-octave bands)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      EQ_FREQUENCIES.forEach((freq, idx) => {
        const x = Math.round(freqToX(freq, plotW)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, PAD_TOP);
        ctx.lineTo(x, PAD_TOP + plotH);
        ctx.strokeStyle = activeIdx === idx ? 'rgba(245, 158, 11, 0.28)' : 'rgba(148, 163, 184, 0.065)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Display every 2nd label (plus 20k endpoint) so 30-band labels never collide
        if (idx % 2 === 0 || idx === EQ_FREQUENCIES.length - 1 || activeIdx === idx) {
          ctx.fillStyle = activeIdx === idx ? '#F59E0B' : '#64748B';
          ctx.fillText(EQ_FREQUENCY_LABELS[idx], x, PAD_TOP + plotH + 8);
        }
      });

      // Outer plot frame
      ctx.strokeStyle = '#1E2533';
      ctx.lineWidth = 1;
      ctx.strokeRect(PAD_LEFT + 0.5, PAD_TOP + 0.5, plotW - 1, plotH - 1);

      // 4. Live Spectrum FFT (Clipped to plot area)
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD_LEFT, PAD_TOP, plotW, plotH);
      ctx.clip();

      const sr = dspEngine.getSampleRate();
      const isEnginePlaying = dspEngine.getIsPlaying();
      if (showPre) {
        sampleSpectrumAtLogPoints(isEnginePlaying ? dspEngine.getSpectrumData(false) : null, smoothedPreRef.current, sr);
        ctx.beginPath();
        for (let i = 0; i < frequencyPoints.length; i++) {
          const x = freqToX(frequencyPoints[i], plotW);
          const mag = smoothedPreRef.current[i];
          const y = PAD_TOP + plotH - mag * (plotH * 0.92);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (showPost) {
        sampleSpectrumAtLogPoints(isEnginePlaying ? dspEngine.getSpectrumData(true) : null, smoothedPostRef.current, sr);
        ctx.beginPath();
        ctx.moveTo(PAD_LEFT, PAD_TOP + plotH);
        for (let i = 0; i < frequencyPoints.length; i++) {
          const x = freqToX(frequencyPoints[i], plotW);
          const mag = smoothedPostRef.current[i];
          const y = PAD_TOP + plotH - mag * (plotH * 0.92);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(PAD_LEFT + plotW, PAD_TOP + plotH);
        ctx.closePath();

        const specGrad = ctx.createLinearGradient(0, PAD_TOP, 0, PAD_TOP + plotH);
        specGrad.addColorStop(0, 'rgba(6, 182, 212, 0.30)');
        specGrad.addColorStop(0.65, 'rgba(6, 182, 212, 0.10)');
        specGrad.addColorStop(1, 'rgba(6, 182, 212, 0.01)');
        ctx.fillStyle = specGrad;
        ctx.fill();

        // Top trace line
        ctx.beginPath();
        for (let i = 0; i < frequencyPoints.length; i++) {
          const x = freqToX(frequencyPoints[i], plotW);
          const mag = smoothedPostRef.current[i];
          const y = PAD_TOP + plotH - mag * (plotH * 0.92);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // 5. Combined EQ Frequency Response Curve
      const responseDb = dspEngine.computeCombinedFrequencyResponse(frequencyPoints);
      const zeroY = dbToY(0, plotH);

      // Fill relative to 0 dB line
      ctx.beginPath();
      ctx.moveTo(freqToX(frequencyPoints[0], plotW), zeroY);
      for (let i = 0; i < frequencyPoints.length; i++) {
        const x = freqToX(frequencyPoints[i], plotW);
        const y = dbToY(responseDb[i], plotH);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(freqToX(frequencyPoints[frequencyPoints.length - 1], plotW), zeroY);
      ctx.closePath();
      ctx.fillStyle = bypassed ? 'rgba(148, 163, 184, 0.08)' : 'rgba(245, 158, 11, 0.14)';
      ctx.fill();

      // Main EQ curve stroke
      ctx.beginPath();
      for (let i = 0; i < frequencyPoints.length; i++) {
        const x = freqToX(frequencyPoints[i], plotW);
        const y = dbToY(responseDb[i], plotH);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = bypassed ? '#64748B' : '#F59E0B';
      ctx.lineWidth = 2.25;
      ctx.stroke();

      ctx.restore(); // end plot clip

      // 6. 30 Draggable Band Control Nodes
      EQ_FREQUENCIES.forEach((freq, idx) => {
        const gainDb = curBands[idx] ?? 0;
        const x = freqToX(freq, plotW);
        const y = dbToY(gainDb, plotH);
        const isActive = activeIdx === idx;

        // Vertical stem from 0dB to node
        if (Math.abs(gainDb) > 0.05) {
          ctx.beginPath();
          ctx.moveTo(x, zeroY);
          ctx.lineTo(x, y);
          ctx.strokeStyle = bypassed ? 'rgba(100,116,139,0.35)' : 'rgba(245, 158, 11, 0.35)';
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }

        // Outer halo when active/hovered
        if (isActive) {
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.fill();
        }

        // Node circle
        ctx.beginPath();
        ctx.arc(x, y, isActive ? 4.8 : 3.4, 0, Math.PI * 2);
        ctx.fillStyle = bypassed ? '#475569' : Math.abs(gainDb) > 0.05 || isActive ? '#F59E0B' : '#0F172A';
        ctx.fill();
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = bypassed ? '#94A3B8' : isActive ? '#FEF3C7' : '#F59E0B';
        ctx.stroke();
      });

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [frequencyPoints, size]);

  const findNearestBand = useCallback(
    (localX: number, localY: number, maxPixelDist = 18): number | null => {
      const plotW = size.width - PAD_LEFT - PAD_RIGHT;
      const plotH = size.height - PAD_TOP - PAD_BOTTOM;
      let bestIdx: number | null = null;
      let bestDist = maxPixelDist;

      EQ_FREQUENCIES.forEach((freq, idx) => {
        const bx = freqToX(freq, plotW);
        const by = dbToY(bands[idx] ?? 0, plotH);
        const dist = Math.hypot(localX - bx, localY - by);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      return bestIdx;
    },
    [bands, size]
  );

  const findNearestFreqBand = useCallback(
    (localX: number): number => {
      const plotW = size.width - PAD_LEFT - PAD_RIGHT;
      let bestIdx = 0;
      let bestDx = Infinity;
      EQ_FREQUENCIES.forEach((freq, idx) => {
        const dx = Math.abs(localX - freqToX(freq, plotW));
        if (dx < bestDx) {
          bestDx = dx;
          bestIdx = idx;
        }
      });
      return bestIdx;
    },
    [size]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const plotH = size.height - PAD_TOP - PAD_BOTTOM;

    const hitBand = findNearestBand(x, y, 20);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (hitBand !== null) {
      dragModeRef.current = {
        type: 'node',
        bandIdx: hitBand,
        startY: y,
        startDb: bands[hitBand] ?? 0,
      };
      onActiveBandChange(hitBand);
    } else {
      // Draw curve mode across nearest band
      const nearest = findNearestFreqBand(x);
      const rawDb = yToDb(y, plotH);
      const clamped = Math.max(-BAND_CLAMP, Math.min(BAND_CLAMP, Math.round(rawDb * 2) / 2));
      dragModeRef.current = {
        type: 'draw',
        bandIdx: nearest,
        startY: y,
        startDb: clamped,
      };
      onActiveBandChange(nearest);
      onBandChange(nearest, clamped);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const plotW = size.width - PAD_LEFT - PAD_RIGHT;
    const plotH = size.height - PAD_TOP - PAD_BOTTOM;

    const freq = xToFreq(x, plotW);
    const db = yToDb(y, plotH);

    if (dragModeRef.current) {
      if (dragModeRef.current.type === 'node' && dragModeRef.current.bandIdx !== null) {
        const idx = dragModeRef.current.bandIdx;
        const deltaPx = y - dragModeRef.current.startY;
        const sensitivity = e.shiftKey ? 0.25 : 1; // Shift for fine 0.1 dB precision
        const deltaDb = -(deltaPx / plotH) * (MAX_DB - MIN_DB) * sensitivity;
        const nextDb = Math.max(-BAND_CLAMP, Math.min(BAND_CLAMP, dragModeRef.current.startDb + deltaDb));
        const rounded = e.shiftKey ? Math.round(nextDb * 10) / 10 : Math.round(nextDb * 2) / 2;
        onBandChange(idx, rounded);
        setHoverInfo({ x, y, freq: EQ_FREQUENCIES[idx], db: rounded, bandIdx: idx });
      } else if (dragModeRef.current.type === 'draw') {
        const nearest = findNearestFreqBand(x);
        const clamped = Math.max(-BAND_CLAMP, Math.min(BAND_CLAMP, Math.round(db * 2) / 2));
        onActiveBandChange(nearest);
        onBandChange(nearest, clamped);
        setHoverInfo({ x, y, freq: EQ_FREQUENCIES[nearest], db: clamped, bandIdx: nearest });
      }
      return;
    }

    const hitBand = findNearestBand(x, y, 16);
    onActiveBandChange(hitBand);
    setHoverInfo({
      x,
      y,
      freq: hitBand !== null ? EQ_FREQUENCIES[hitBand] : freq,
      db: hitBand !== null ? bands[hitBand] : db,
      bandIdx: hitBand,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragModeRef.current) {
      dragModeRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hitBand = findNearestBand(x, y, 22);
    if (hitBand !== null) {
      onBandChange(hitBand, 0);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (activeBandIndex === null) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.5;
    const delta = e.deltaY < 0 ? step : -step;
    const next = Math.max(-BAND_CLAMP, Math.min(BAND_CLAMP, Math.round((bands[activeBandIndex] + delta) * 10) / 10));
    onBandChange(activeBandIndex, next);
  };

  const formatFreq = (hz: number) => (hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 0 : 1)} kHz` : `${Math.round(hz)} Hz`);

  return (
    <div ref={containerRef} className="relative w-full h-[270px] select-none overflow-hidden rounded-md border border-[#1E2533] bg-[#0B0E15]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          if (!dragModeRef.current) {
            setHoverInfo(null);
            onActiveBandChange(null);
          }
        }}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        className="block w-full h-full cursor-crosshair touch-none"
      />

      {/* Precision Crosshair Coordinate HUD */}
      {hoverInfo && (
        <div className="pointer-events-none absolute top-2.5 right-3 flex items-center gap-3 rounded border border-[#222938] bg-[#090B10]/90 px-2.5 py-1 text-[11px] font-mono tabular-nums text-slate-300">
          {hoverInfo.bandIdx !== null && (
            <span className="text-amber-400">Band {hoverInfo.bandIdx + 1}</span>
          )}
          <span>{formatFreq(hoverInfo.freq)}</span>
          <span className={hoverInfo.db > 0 ? 'text-amber-400' : hoverInfo.db < 0 ? 'text-cyan-400' : 'text-slate-300'}>
            {hoverInfo.db > 0 ? `+${hoverInfo.db.toFixed(1)}` : hoverInfo.db.toFixed(1)} dB
          </span>
        </div>
      )}

      {/* Interaction Hint */}
      <div className="pointer-events-none absolute top-2.5 left-12 text-[11px] text-slate-500">
        Seret titik atau gambar kurva · Klik ganda untuk 0.0 dB · Shift untuk presisi 0.1 dB
      </div>
    </div>
  );
};
