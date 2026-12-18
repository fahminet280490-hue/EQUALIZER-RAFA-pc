import React, { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';

interface ApoExportModalProps {
  open: boolean;
  configText: string;
  presetName: string;
  onClose: () => void;
}

export const ApoExportModal: React.FC<ApoExportModalProps> = ({ open, configText, presetName, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(configText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([configText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `config-${presetName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl rounded-md border border-[#252D3D] bg-[#11151E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1E2533] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Ekspor Konfigurasi Equalizer APO (Windows)</h3>
            <p className="text-xs text-slate-400">Terapkan kurva EQ-15 ini secara system-wide di Windows melalui Equalizer APO.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Modal"
            className="rounded p-1.5 text-slate-400 hover:bg-[#1B2130] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <pre className="max-h-64 overflow-auto rounded border border-[#1E2533] bg-[#090B10] p-3.5 font-mono text-xs leading-relaxed text-cyan-200 select-all">
            {configText}
          </pre>

          <p className="text-xs text-slate-400">
            Petunjuk Windows: Salin isi di atas ke file <span className="font-mono text-slate-200">C:\Program Files\EqualizerAPO\config\config.txt</span> dan aktifkan perangkat output Anda di Configurator.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#1E2533] px-5 py-3 bg-[#0E121B]">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded border border-[#252D3D] bg-[#171C28] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Tersalin' : 'Salin Teks'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh config.txt
          </button>
        </div>
      </div>
    </div>
  );
};
