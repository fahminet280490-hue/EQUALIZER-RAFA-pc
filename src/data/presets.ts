import { EQ_FREQUENCIES, EqPreset, ExternalVstEntry, LimiterSettings, VstPluginInstance } from '../types/audio';

export const DEFAULT_LIMITER: LimiterSettings = {
  enabled: true,
  threshold: -3.0,
  ceiling: -0.3,
  release: 120,
  attack: 2.0,
  ratio: 20,
  knee: 2,
  softClip: true,
  autoMakeup: false,
};

export const BUILT_IN_PRESETS: EqPreset[] = [
  {
    id: 'flat-reference',
    name: 'Flat (Referensi)',
    category: 'built-in',
    description: 'Respon frekuensi 30-band netral tanpa pewarnaan sinyal dengan limiter transparan.',
    preampDb: 0,
    qFactor: 4.0,
    bands: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -2.0, ceiling: -0.3, ratio: 20 },
    stereoWidth: 100,
    updatedAt: 0,
  },
  {
    id: 'bass-boost-punch',
    name: 'Bass Boost & Sub Punch',
    category: 'built-in',
    description: 'Dorongan sub-bass 25-63 Hz terkontrol dan kick punch di 100 Hz tanpa distorsi clipping.',
    preampDb: -3.5,
    qFactor: 3.8,
    bands: [
      4.0, 5.0, 6.0, 6.0, 5.5, 4.5, 3.5, 2.5, 1.5, 0.5,
      0, -0.5, -0.5, -0.5, 0, 0, 0, 0.5, 0.5, 1.0,
      1.5, 1.5, 2.0, 2.5, 2.5, 2.0, 1.5, 1.0, 0.5, 0,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -3.5, ceiling: -0.3, release: 95, softClip: true },
    stereoWidth: 105,
    updatedAt: 0,
  },
  {
    id: 'vocal-podcast-clarity',
    name: 'Vokal & Podcast Jernih',
    category: 'built-in',
    description: 'Mengurangi gemuruh frekuensi rendah dan menonjolkan artikulasi vokal 1.6-4 kHz.',
    preampDb: -1.5,
    qFactor: 4.1,
    bands: [
      -7.0, -6.0, -5.0, -4.0, -3.0, -2.0, -1.5, -1.0, 0, 0.5,
      0.5, 0, -1.0, -0.5, 0.5, 1.0, 2.0, 2.5, 3.5, 4.0,
      4.5, 4.5, 4.0, 3.0, 2.5, 1.5, 1.0, 0, -1.0, -2.0,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -6.0, ceiling: -0.5, release: 160, ratio: 12 },
    stereoWidth: 90,
    updatedAt: 0,
  },
  {
    id: 'studio-master-warmth',
    name: 'Studio Warmth & Detail',
    category: 'built-in',
    description: 'Kurva mastering hangat dengan low-mid halus dan kilau high-frequency terbuka.',
    preampDb: -2.0,
    qFactor: 3.6,
    bands: [
      1.0, 1.5, 2.0, 2.0, 2.0, 1.5, 1.5, 1.0, 1.0, 0.5,
      0.5, 0, -0.5, -0.5, -1.0, -0.5, 0, 0.5, 0.5, 1.0,
      1.5, 2.0, 2.5, 2.5, 3.0, 3.5, 3.5, 3.0, 2.5, 1.5,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -2.5, ceiling: -0.2, release: 110, softClip: true },
    stereoWidth: 110,
    updatedAt: 0,
  },
  {
    id: 'electronic-club',
    name: 'Electronic / Club V-Shape',
    category: 'built-in',
    description: 'Sub-bass dalam, mid sedikit teredam untuk ruang vokal, dan hi-hat tajam bertenaga.',
    preampDb: -4.0,
    qFactor: 3.9,
    bands: [
      4.5, 5.5, 6.5, 6.0, 5.0, 4.0, 3.0, 1.5, 0.5, -0.5,
      -1.5, -2.0, -2.5, -2.5, -2.0, -1.5, -1.0, 0, 0.5, 1.5,
      2.5, 3.5, 4.5, 5.0, 5.5, 5.5, 5.0, 4.0, 3.5, 2.5,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -4.0, ceiling: -0.2, release: 75, ratio: 20, softClip: true },
    stereoWidth: 120,
    updatedAt: 0,
  },
  {
    id: 'gaming-fps-footsteps',
    name: 'Gaming FPS (Detail Langkah)',
    category: 'built-in',
    description: 'Memangkas dentuman ledakan berlebih dan mengangkat rentang 2-6.3 kHz untuk presisi spasial.',
    preampDb: -2.5,
    qFactor: 4.2,
    bands: [
      -5.0, -4.5, -4.0, -3.5, -3.0, -2.0, -1.5, -1.0, -0.5, 0,
      0, 0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.5,
      5.0, 5.5, 6.0, 5.5, 4.5, 3.0, 2.0, 1.0, 0.5, 0,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -8.0, ceiling: -0.5, attack: 1.0, release: 140, ratio: 12 },
    stereoWidth: 130,
    updatedAt: 0,
  },
  {
    id: 'cinema-surround',
    name: 'Sinema & Home Theater',
    category: 'built-in',
    description: 'Ekstensi sub-bass LFE sinematik dengan dialog jelas dan lebar stereo maksimal.',
    preampDb: -2.5,
    qFactor: 3.7,
    bands: [
      5.5, 5.5, 5.0, 4.0, 3.5, 2.5, 1.5, 0.5, 0, -0.5,
      -0.5, -0.5, 0, 0.5, 1.0, 1.5, 2.0, 2.5, 2.5, 2.0,
      2.0, 1.5, 1.5, 2.0, 2.5, 3.0, 3.0, 2.5, 2.0, 1.0,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -5.0, ceiling: -0.3, release: 200, ratio: 12 },
    stereoWidth: 135,
    updatedAt: 0,
  },
  {
    id: 'late-night-leveler',
    name: 'Mode Malam (Dynamic Leveler)',
    category: 'built-in',
    description: 'Kompresi puncak agresif dengan pengurangan sub-bass agar nyaman didengar di volume rendah.',
    preampDb: 1.0,
    qFactor: 3.8,
    bands: [
      -8.0, -7.0, -5.5, -4.0, -3.0, -2.0, -1.0, 0, 0.5, 1.0,
      1.5, 1.5, 1.5, 1.0, 1.0, 1.0, 1.5, 1.5, 2.0, 2.0,
      2.0, 1.5, 1.5, 1.0, 0.5, 0, -1.0, -2.0, -2.5, -3.5,
    ],
    limiter: { ...DEFAULT_LIMITER, threshold: -12.0, ceiling: -1.5, attack: 1.0, release: 260, ratio: 12, autoMakeup: true },
    stereoWidth: 95,
    updatedAt: 0,
  },
];

export function generateEqualizerApoConfig(
  presetName: string,
  preampDb: number,
  bands: number[],
  limiter: LimiterSettings,
  vstPlugins: VstPluginInstance[] = [],
  externalVsts: ExternalVstEntry[] = []
): string {
  const pairs = EQ_FREQUENCIES.map((freq, idx) => `${freq} ${bands[idx].toFixed(1)}`).join('; ');
  const lines = [
    `# WinAudio EQ-15 DSP — Konfigurasi Equalizer APO Windows`,
    `# Preset: ${presetName}`,
    `# Salin ke C:\\Program Files\\EqualizerAPO\\config\\config.txt`,
    ``,
    `Preamp: ${preampDb.toFixed(1)} dB`,
    `GraphicEQ: ${pairs}`,
  ];

  const activeExternal = externalVsts.filter((v) => v.enabled && v.dllPath.trim().length > 0);
  if (activeExternal.length > 0) {
    lines.push(``, `# Eksternal Windows VST2 Plugins`);
    activeExternal.forEach((vst) => {
      const paramPart = vst.paramsString.trim() ? ` ${vst.paramsString.trim()}` : '';
      lines.push(`VSTPlugin: Library "${vst.dllPath.trim()}"${paramPart}`);
    });
  }

  const activeInternal = vstPlugins.filter((v) => v.enabled);
  if (activeInternal.length > 0) {
    lines.push(``, `# Rantai VST Internal Aktif di WinAudio DSP:`);
    activeInternal.forEach((v, idx) => {
      const summary = Object.entries(v.params)
        .map(([k, val]) => `${k}=${val}`)
        .join(', ');
      lines.push(`# [${idx + 1}] ${v.name}: ${summary}`);
    });
  }

  if (limiter.enabled) {
    lines.push(
      ``,
      `# Catatan DSP Limiter (Gunakan VST2 Limiter di Equalizer APO jika diperlukan):`,
      `# Threshold: ${limiter.threshold.toFixed(1)} dB | Ceiling: ${limiter.ceiling.toFixed(1)} dB | Release: ${limiter.release} ms`
    );
  }

  return lines.join('\n');
}
