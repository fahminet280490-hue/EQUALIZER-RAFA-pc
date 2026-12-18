import React, { useState } from 'react';
import { Check, Copy, Download, FileCode, Package, X } from 'lucide-react';
import appXamlRaw from '../../windows-native/App.xaml?raw';
import appXamlCsRaw from '../../windows-native/App.xaml.cs?raw';
import buildBatRaw from '../../windows-native/build-setup.bat?raw';
import dspProviderRaw from '../../windows-native/Audio/Eq15DspProvider.cs?raw';
import wasapiServiceRaw from '../../windows-native/Audio/WasapiDeviceService.cs?raw';
import innoIssRaw from '../../windows-native/Installer/WinAudioEQ15_Setup.iss?raw';
import mainWindowXamlRaw from '../../windows-native/MainWindow.xaml?raw';
import mainWindowCsRaw from '../../windows-native/MainWindow.xaml.cs?raw';
import csprojRaw from '../../windows-native/WinAudioEQ15.csproj?raw';
import electronBuilderRaw from '../../electron-builder.yml?raw';

interface SetupExeModalProps {
  open: boolean;
  onClose: () => void;
}

const CSHARP_FILES = [
  { id: 'csproj', name: 'WinAudioEQ15.csproj', path: 'windows-native/WinAudioEQ15.csproj', content: csprojRaw },
  { id: 'dsp', name: 'Eq15DspProvider.cs', path: 'windows-native/Audio/Eq15DspProvider.cs', content: dspProviderRaw },
  { id: 'wasapi', name: 'WasapiDeviceService.cs', path: 'windows-native/Audio/WasapiDeviceService.cs', content: wasapiServiceRaw },
  { id: 'xaml', name: 'MainWindow.xaml', path: 'windows-native/MainWindow.xaml', content: mainWindowXamlRaw },
  { id: 'xamlcs', name: 'MainWindow.xaml.cs', path: 'windows-native/MainWindow.xaml.cs', content: mainWindowCsRaw },
  { id: 'appxaml', name: 'App.xaml', path: 'windows-native/App.xaml', content: appXamlRaw },
  { id: 'appcs', name: 'App.xaml.cs', path: 'windows-native/App.xaml.cs', content: appXamlCsRaw },
  { id: 'iss', name: 'WinAudioEQ15_Setup.iss', path: 'windows-native/Installer/WinAudioEQ15_Setup.iss', content: innoIssRaw },
  { id: 'bat', name: 'build-setup.bat', path: 'windows-native/build-setup.bat', content: buildBatRaw },
] as const;

export const SetupExeModal: React.FC<SetupExeModalProps> = ({ open, onClose }) => {
  const [target, setTarget] = useState<'csharp' | 'electron'>('csharp');
  const [selectedFileId, setSelectedFileId] = useState<string>('dsp');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const currentFile = CSHARP_FILES.find((f) => f.id === selectedFileId) ?? CSHARP_FILES[0];
  const activeCode = target === 'csharp' ? currentFile.content : electronBuilderRaw;
  const activeFileName = target === 'csharp' ? currentFile.name : 'electron-builder.yml';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-4xl rounded-md border border-[#252D3D] bg-[#11151E] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E2533] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Package className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-100 truncate">
                Konversi & Build Installer Setup.exe (Windows)
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Kode sumber native C# (.NET 8 WPF + NAudio + Inno Setup) & konfigurasi NSIS Electron tersedia di proyek.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Modal Setup"
            className="rounded p-1.5 text-slate-400 hover:bg-[#1B2130] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Target Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2533] bg-[#0D1017] px-5 py-2.5">
          <div className="flex items-center rounded border border-[#252D3D] bg-[#090B10] p-0.5">
            <button
              type="button"
              onClick={() => setTarget('csharp')}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                target === 'csharp' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              C# .NET 8 WPF + Inno Setup (.exe)
            </button>
            <button
              type="button"
              onClick={() => setTarget('electron')}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                target === 'electron' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Electron NSIS Setup (.exe)
            </button>
          </div>

          <span className="font-mono text-[11px] text-slate-400">
            {target === 'csharp' ? 'Output: WinAudioEQ15_Setup.exe' : 'Output: WinAudio-EQ15-DSP-Setup.exe'}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
          {/* Left File / Instruction Sidebar */}
          <div className="border-b md:border-b-0 md:border-r border-[#1E2533] bg-[#0B0E15] p-3 overflow-y-auto space-y-3">
            {target === 'csharp' ? (
              <>
                <div className="text-[11px] font-semibold text-slate-400 px-1">
                  Berkas Proyek C# (windows-native/)
                </div>
                <div className="space-y-1">
                  {CSHARP_FILES.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedFileId(file.id)}
                      className={`w-full flex items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors ${
                        currentFile.id === file.id
                          ? 'bg-[#1A2130] text-amber-300 border border-amber-500/40'
                          : 'text-slate-300 hover:bg-[#141925] border border-transparent'
                      }`}
                    >
                      <FileCode className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      <span className="truncate font-mono text-[11px]">{file.name}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-2.5 p-1 text-xs text-slate-300">
                <p className="font-semibold text-cyan-300">Cara Build Electron Setup.exe:</p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-slate-400 leading-relaxed">
                  <li>Ekspor/unduh repositori proyek ini ke PC Windows Anda.</li>
                  <li>
                    Jalankan: <code className="text-slate-200">npm install</code>
                  </li>
                  <li>
                    Pasang packager: <code className="text-slate-200">npm i -D electron electron-builder</code>
                  </li>
                  <li>
                    Build installer: <code className="text-slate-200">npm run build && npx electron-builder --win nsis</code>
                  </li>
                </ol>
              </div>
            )}
          </div>

          {/* Right Code Preview & Build Command */}
          <div className="flex flex-col overflow-hidden bg-[#090B10]">
            <div className="flex items-center justify-between border-b border-[#1A202D] px-4 py-2 text-[11px] text-slate-400">
              <span className="font-mono truncate">
                {target === 'csharp' ? currentFile.path : 'electron-builder.yml (+ electron/main.cjs)'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded border border-[#252D3D] bg-[#171C28] px-2.5 py-1 text-[11px] text-slate-200 hover:border-slate-500"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Tersalin' : 'Salin'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadFile}
                  className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Download className="h-3 w-3" />
                  Unduh File
                </button>
              </div>
            </div>

            <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200">
              {activeCode}
            </pre>

            <div className="border-t border-[#1E2533] bg-[#0D1017] px-4 py-2.5 text-xs text-slate-400">
              {target === 'csharp' ? (
                <span>
                  Perintah Build di Windows: buka folder <span className="font-mono text-slate-200">windows-native</span> lalu jalankan{' '}
                  <span className="font-mono text-amber-300">build-setup.bat</span> (butuh .NET 8 SDK & Inno Setup 6) untuk menghasilkan{' '}
                  <span className="font-mono text-emerald-400">Output\WinAudioEQ15_Setup.exe</span>.
                </span>
              ) : (
                <span>
                  Berkas <span className="font-mono text-slate-200">electron/main.cjs</span>,{' '}
                  <span className="font-mono text-slate-200">electron/preload.cjs</span>, dan{' '}
                  <span className="font-mono text-slate-200">electron-builder.yml</span> sudah siap di proyek untuk paket installer NSIS Windows.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
