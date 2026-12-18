# WinAudio EQ-30 DSP
WinAudio EQ-30 DSP adalah konsol kontrol audio desktop/web untuk Windows dengan:
- Equalizer grafis **30-band** pada rentang **25 Hz–20 kHz**
- DSP limiter dan soft clipping dengan telemetri real-time
- Manajemen preset bawaan dan preset kustom
- Rangkaian efek VST internal berbasis Web Audio
- Pemilihan perangkat output Windows serta kontrol volume dan mute
- Sumber audio uji, file lokal, mikrofon, dan loopback sistem
- Ekspor konfigurasi Equalizer APO
- Pembuatan installer `.exe` untuk Electron atau aplikasi native C#/.NET 8 WPF
> Nama `EQ-15` masih muncul pada beberapa nama berkas dan metadata lama. Implementasi aktif menggunakan 30 filter di `src/types/audio.ts` dan 30 slider DSP di aplikasi native serta antarmuka web.
## Tampilan dan fitur utama
- **Grafis EQ interaktif**: edit langsung pada kanvas, fader vertikal, preamp, faktor Q, bypass EQ, dan spektrum sebelum/sesudah pemrosesan.
- **Preset A/B**: dua memori kurva, preset bawaan, simpan/hapus preset kustom, ekspor/impor JSON.
- **Output Windows**: deteksi perangkat output, volume utama, mute, balance, lebar stereo, mono sum, dan pertukaran kanal.
- **Rantai VST internal**:
  - WarmTube Saturator
  - SubHarmonic Bass
  - SpaceVerb Hall
  - EchoTape Stereo
  - WideMod Chorus
  - LinearCut 24dB
- **DSP Limiter**: threshold, ceiling, attack, release, ratio, knee, soft clip, dan auto makeup.
- **Sumber audio**:
  - Synth pad
  - Pink noise
  - Sub pulse
  - Frekuensi sweep
  - Pemutar file audio lokal
  - Capture mikrofon atau loopback sistem
- **Exporter**:
  - JSON untuk konfigurasi aplikasi
  - Konfigurasi teks Equalizer APO
  - Paket sumber/pembangun installer untuk C# WPF dan Electron
## Arsitektur
Repositori ini berisi dua implementasi klien yang berjalan dari kode yang terpisah:
1. **Antarmuka React + Web Audio** di `src/`
   - Vite membangun aplikasi web.
   - `dspEngine.ts` membentuk rantai pemrosesan Web Audio.
   - `localStorage` menyimpan preset, status konsol, dan rak VST.
   - Electron dapat membungkus hasil build Vite sebagai aplikasi desktop.
2. **Aplikasi native C# WPF** di `windows-native/`
   - Menggunakan `.NET 8`, WPF, NAudio, dan WASAPI.
   - Memproses file audio atau loopback Windows melalui 30 filter peaking EQ.
   - Mengontrol volume/mute perangkat render Windows dan menampilkan telemetry limiter.
Kedua implementasi berbagi konsep DSP yang sama, tetapi tidak terhubung sebagai satu process: aplikasi Electron/React menggunakan Web Audio, sedangkan aplikasi WPF menggunakan NAudio.
## Teknologi
| Bagian | Teknologi |
|---|---|
| Web UI | React 19, TypeScript, Vite 8 |
| Styling | Tailwind CSS 4, CSS |
| Audio browser | Web Audio API, AnalyserNode, MediaDevices |
| Desktop web | Electron, electron-builder/NSIS |
| Desktop native | .NET 8, WPF, NAudio 2.2.1 |
| Installer native | Inno Setup 6 |
| CI/CD | GitHub Actions |
## Struktur repositori
```text
.
├── src/
│   ├── App.tsx                 # State utama, preset, sumber audio, dan layout studio
│   ├── audio/dspEngine.ts      # Rantai DSP Web Audio dan sink/route output
│   ├── components/             # EQ, grafik, preset, VST, limiter, dan modal
│   ├── data/presets.ts         # Preset bawaan dan generator config Equalizer APO
│   ├── data/vstCatalog.ts      # Katalog efek DSP dan parameter bawaan
│   ├── types/audio.ts          # Frekuensi EQ dan tipe TypeScript audio
│   └── utils/zipBuilder.ts     # Pembuat paket ZIP sumber installer
├── electron/
│   ├── main.cjs                # Jendela BrowserWindow Electron
│   └── preload.cjs             # Context bridge desktop terbatas
├── windows-native/
│   ├── WinAudioEQ15.csproj     # Proyek WPF .NET 8
│   ├── MainWindow.xaml         # Antarmuka native
│   ├── MainWindow.xaml.cs      # Routing audio, preset, dan binding UI
│   ├── Audio/
│   │   ├── Eq15DspProvider.cs  # 30 filter, stereo matrix, tube, limiter
│   │   └── WasapiDeviceService.cs
│   ├── Installer/              # Skrip Inno Setup
│   └── build-setup.bat         # Build portable dan installer native
├── .github/workflows/
│   └── build-windows-exe.yml   # Build Electron dan native, lalu release
├── package.json
├── vite.config.ts
├── electron-builder.yml
└── tsconfig.json
```
## Prasyarat
### Pengembangan web
- Node.js 24 direkomendasikan
- npm
- Browser modern dengan dukungan Web Audio dan MediaDevices
### Electron desktop
- Node.js 24
- Electron dan electron-builder (dipasang terpisah saat build)
- Windows untuk mengemas installer NSIS `.exe`
### Aplikasi native C#
- Windows 10/11 x64
- .NET 8 SDK
- Inno Setup 6 untuk menghasilkan installer
- NAudio dipulihkan otomatis oleh NuGet saat publish
## Instalasi dan pengembangan web
```bash
npm install
npm run dev
```
Aplikasi Vite dijalankan pada `http://localhost:3000` dan dapat diakses dari network melalui konfigurasi host Vite.
Perintah yang tersedia:
```bash
npm run dev      # Server pengembangan Vite di port 3000
npm run build    # Build produksi ke folder dist/
npm run preview  # Pratinjau hasil build
npm run lint     # Pemeriksaan TypeScript (tsc --noEmit)
npm run clean    # Hapus dist/ dan server.js
```
## Menjalankan dengan Electron
Workflow proyek tidak menyediakan skrip Electron bawaan. Untuk pengujian lokal, jalankan Vite dan Electron secara terpisah:
```bash
npm install
npm install --no-save electron
npm run dev
```
Pada terminal kedua:
```bash
$env:ELECTRON_START_URL="http://localhost:3000"
npx electron .
```
Untuk menghasilkan build Electron NSIS dari Windows:
```powershell
npm install
npx vite build --base=./
npm install --no-save electron electron-builder
npx electron-builder --win nsis --publish never
```
Hasil installer tersedia di `dist-electron/` dengan nama `WinAudio-EQ30-DSP-Setup-<versi>.exe`.
## Build aplikasi native C# WPF
Di Windows, buka PowerShell atau Command Prompt pada folder repositori:
```bat
cd windows-native
dotnet restore WinAudioEQ15.csproj
dotnet build WinAudioEQ15.csproj -c Release -r win-x64
dotnet publish WinAudioEQ15.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o publish\win-x64
```
File executable portable dibuat di:
```text
windows-native/publish/win-x64/WinAudioEQ15.exe
```
Untuk membuat installer native:
```bat
cd windows-native
build-setup.bat
```
Dengan Inno Setup 6 terpasang, installer ditulis ke:
```text
windows-native/Output/WinAudioEQ30_Setup.exe
```
## Build otomatis GitHub Actions
Workflow `.github/workflows/build-windows-exe.yml` dijalankan untuk:
- setiap push ke branch apa pun
- setiap push tag `v*`
- eksekusi manual dari tab **Actions**
Workflow membangun dua artefak:
| Artefak | Isi |
|---|---|
| `WinAudio-EQ30-Native-CSharp-Exe` | Installer Inno Setup dan executable native portable |
| `WinAudio-EQ30-Electron-Setup-Exe` | Installer NSIS berbasis UI React |
Saat push menggunakan tag `v*`, kedua artefak juga dilampirkan ke GitHub Release.
Contoh rilis:
```bash
git tag v1.0.1
git push origin v1.0.1
```
## Variabel lingkungan
Salin `.env.example` sebagai referensi saat menjalankan integrasi AI Studio:
```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```
- `GEMINI_API_KEY` digunakan untuk panggilan Gemini API.
- `APP_URL` digunakan untuk URL hosting/applet dan integrasi yang membutuhkan URL aplikasi.
- Pada AI Studio, variabel biasanya disuntikkan otomatis dari secret panel; repo saat ini tidak memiliki modul server Gemini aktif di struktur sumber.
Vite/HMR juga mengenali `DISABLE_HMR=true` untuk menonaktifkan hot module replacement dan file watching.
## Penyimpanan browser
Status aplikasi React disimpan pada `localStorage`:
| Kunci | Isi |
|---|---|
| `winaudio_eq30_custom_presets_v1` | Preset kustom |
| `winaudio_eq30_state_v1` | Memori slot A, setting output |
| `winaudio_eq30_vst_rack_v1` | Rak VST dan entry VST eksternal |
Menghapus data situs pada browser akan menghapus preset dan konfigurasi tersimpan tersebut.
## Equalizer APO
Modal **Ekspor APO** menghasilkan teks konfigurasi yang dapat disalin atau diunduh. Konfigurasi berisi:
- `Preamp`
- `GraphicEQ` untuk 30 frekuensi ISO
- Catatan VST eksternal aktif
- Parameter VST internal sebagai komentar dokumentasi
- Informasi limiter sebagai komentar
Konfigurasi dapat ditempatkan di:
```text
C:\Program Files\EqualizerAPO\config\config.txt
```
Penggunaan ini perlu instalasi dan konfigurasi Equalizer APO pada device yang sesuai. Nilai `VSTPlugin` ekternal hanya disertakan sebagai metadata/command line VST2 dalam teks ekspor; implementasi browser tidak memuat DLL Windows secara langsung.
## Catatan keterbatasan
- Pemilihan output device melalui `setSinkId` bergantung pada dukungan browser dan izin perangkat.
- Capture sistem atau mikrofon membutuhkan izin browser/OS dan perilaku dapat berbeda antar browser.
- Pemrosesan Web Audio memproses audio sumber browser; ini bukan pengganti Equalizer APO untuk membentuk seluruh output Windows secara sistem-wide.
- Aplikasi WPF native dapat memproses file audio atau loopback WASAPI, tetapi masih mengikuti batasan implementasi audio Windows dan format yang didukung NAudio.
- Beberapa label lama masih menyebut EQ-15 atau nama executable lama (`WinAudioEQ15.exe`); fungsi DSP dan jumlah slider aktual adalah 30-band.
Copied!
