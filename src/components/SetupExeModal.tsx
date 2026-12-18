import React, { useState } from 'react';
import { Archive, Check, Copy, Download, FileCode, Package, X } from 'lucide-react';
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
import ghActionRaw from '../../.github/workflows/build-windows-exe.yml?raw';
import { buildZipBlob } from '../utils/zipBuilder';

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
  { id: 'gh', name: 'build-windows-exe.yml', path: '.github/workflows/build-windows-exe.yml', content: ghActionRaw },
] as const;

export const SetupExeModal: React.FC<SetupExeModalProps> = ({ open, onClose }) => {
  const [target, setTarget] = useState<'csharp' | 'electron'>('csharp');
  const [selectedFileId, setSelectedFileId] = useState<string>('bat');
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

  const handleDownloadZipBundle = () => {
    const zipEntries = [
      { path: 'WinAudioEQ15.csproj', content: csprojRaw },
      { path: 'Audio/Eq15DspProvider.cs', content: dspProviderRaw },
      { path: 'Audio/WasapiDeviceService.cs', content: wasapiServiceRaw },
      { path: 'MainWindow.xaml', content: mainWindowXamlRaw },
      { path: 'MainWindow.xaml.cs', content: mainWindowCsRaw },
      { path: 'App.xaml', content: appXamlRaw },
      { path: 'App.xaml.cs', content: appXamlCsRaw },
      { path: 'Installer/WinAudioEQ15_Setup.iss', content: innoIssRaw },
      { path: 'build-setup.bat', content: buildBatRaw },
      { path: '.github/workflows/build-windows-exe.yml', content: ghActionRaw },
    ];
    const blob = buildZipBlob(zipEntries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'WinAudioEQ30-Windows-Source.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-4xl rounded-md border border-[#252D3D] bg-[#11151E] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E2533] px-5 py-3.5 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Package className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-100 truncate">
                Paket Build Installer Setup.exe (Windows x64)
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Lingkungan browser Linux tidak memiliki kompiler Windows — unduh paket ZIP untuk build 1-klik di Windows atau via GitHub Actions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Modal Setup"
            className="rounded p-1.5 text-slate-400 hover:bg-[#1B2130] hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Target Switcher & One-Click ZIP Download */}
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

          <button
            type="button"
            onClick={handleDownloadZipBundle}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Archive className="h-3.5 w-3.5" />
            Unduh Paket Proyek (.zip)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
          {/* Left File / Instruction Sidebar */}
          <div className="border-b md:border-b-0 md:border-r border-[#1E2533] bg-[#0B0E15] p-3 overflow-y-auto space-y-3">
            {target === 'csharp' ? (
              <>
                <div className="text-[11px] font-semibold text-slate-400 px-1">
                  Berkas Proyek Windows (10 file)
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
                  <li>Ekspor/push proyek ini ke PC Windows atau GitHub.</li>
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
                  Cara tercepat: klik <strong className="text-emerald-400">Unduh Paket Proyek (.zip)</strong>, ekstrak di Windows, lalu jalankan{' '}
                  <span className="font-mono text-amber-300">build-setup.bat</span> untuk menghasilkan{' '}
                  <span className="font-mono text-emerald-400">Output\WinAudioEQ30_Setup.exe</span>.
                </span>
              ) : (
                <span>
                  Output Electron NSIS: <span className="font-mono text-cyan-300">dist-electron\WinAudio-EQ30-DSP-Setup-1.0.0.exe</span>.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
