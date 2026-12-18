import { BuiltinVstType, VstPluginInstance } from '../types/audio';

export interface VstParamSchema {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultValue: number;
}

export interface VstPluginCatalogItem {
  type: BuiltinVstType;
  name: string;
  vendor: string;
  category: string;
  description: string;
  params: VstParamSchema[];
}

export const VST_PLUGIN_CATALOG: VstPluginCatalogItem[] = [
  {
    type: 'tube_saturator',
    name: 'WarmTube Saturator',
    vendor: 'WinDSP Analog',
    category: 'Harmonik / Drive',
    description: 'Menambahkan kehangatan harmonik tabung analog dan kepadatan mid-low tanpa clipping keras.',
    params: [
      { key: 'drive', label: 'Tube Drive', min: 0, max: 18, step: 0.5, unit: 'dB', defaultValue: 5.5 },
      { key: 'tone', label: 'Warmth LPF', min: 2500, max: 18000, step: 250, unit: 'Hz', defaultValue: 12500 },
      { key: 'output', label: 'Output Trim', min: -12, max: 6, step: 0.5, unit: 'dB', defaultValue: -1.5 },
      { key: 'mix', label: 'Dry / Wet', min: 0, max: 100, step: 1, unit: '%', defaultValue: 45 },
    ],
  },
  {
    type: 'sub_exciter',
    name: 'SubHarmonic Bass',
    vendor: 'WinDSP Dynamics',
    category: 'Sub-Bass Exciter',
    description: 'Mempertebal pukulan sub-bass pada speaker/headphone dengan generator harmonik frekuensi rendah.',
    params: [
      { key: 'cutoff', label: 'Crossover', min: 45, max: 150, step: 5, unit: 'Hz', defaultValue: 90 },
      { key: 'punch', label: 'Sub Punch', min: 0, max: 12, step: 0.5, unit: 'dB', defaultValue: 4.5 },
      { key: 'amount', label: 'Harmonic Mix', min: 0, max: 100, step: 1, unit: '%', defaultValue: 35 },
    ],
  },
  {
    type: 'studio_reverb',
    name: 'SpaceVerb Hall',
    vendor: 'WinDSP Acoustics',
    category: 'Spatial Reverb',
    description: 'Reverb konvolusi stereo algoritmik untuk menciptakan ruang panggung akustik yang luas.',
    params: [
      { key: 'decay', label: 'Room Decay', min: 0.4, max: 4.0, step: 0.1, unit: 's', defaultValue: 1.6 },
      { key: 'predelay', label: 'Pre-Delay', min: 0, max: 80, step: 2, unit: 'ms', defaultValue: 18 },
      { key: 'damping', label: 'HF Damping', min: 1500, max: 16000, step: 250, unit: 'Hz', defaultValue: 6800 },
      { key: 'mix', label: 'Wet Mix', min: 0, max: 100, step: 1, unit: '%', defaultValue: 22 },
    ],
  },
  {
    type: 'tape_delay',
    name: 'EchoTape Stereo',
    vendor: 'WinDSP Time',
    category: 'Tape Delay',
    description: 'Delay pita analog stereo dengan filter saturasi feedback dan mode pantulan lebar.',
    params: [
      { key: 'time', label: 'Delay Time', min: 40, max: 750, step: 10, unit: 'ms', defaultValue: 240 },
      { key: 'feedback', label: 'Feedback', min: 0, max: 78, step: 2, unit: '%', defaultValue: 32 },
      { key: 'tone', label: 'Tape Tone', min: 1200, max: 10000, step: 200, unit: 'Hz', defaultValue: 4200 },
      { key: 'mix', label: 'Wet Mix', min: 0, max: 100, step: 1, unit: '%', defaultValue: 18 },
    ],
  },
  {
    type: 'stereo_chorus',
    name: 'WideMod Chorus',
    vendor: 'WinDSP Modulation',
    category: 'Modulasi Stereo',
    description: 'Chorus stereo LFO ganda untuk memperlebar citra vokal, synth, dan instrumen akustik.',
    params: [
      { key: 'rate', label: 'LFO Rate', min: 0.1, max: 5.0, step: 0.1, unit: 'Hz', defaultValue: 0.9 },
      { key: 'depth', label: 'Mod Depth', min: 0.5, max: 8.0, step: 0.5, unit: 'ms', defaultValue: 3.0 },
      { key: 'mix', label: 'Wet Mix', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
    ],
  },
  {
    type: 'master_filter',
    name: 'LinearCut 24dB',
    vendor: 'WinDSP Mastering',
    category: 'Filter Presisi',
    description: 'High-pass & Low-pass 24 dB/oktaf untuk memangkas gemuruh subsonik dan desis ultrasonik.',
    params: [
      { key: 'hpf', label: 'High-Pass', min: 20, max: 300, step: 5, unit: 'Hz', defaultValue: 30 },
      { key: 'lpf', label: 'Low-Pass', min: 4000, max: 20000, step: 250, unit: 'Hz', defaultValue: 18500 },
    ],
  },
];

export function createVstInstance(type: BuiltinVstType): VstPluginInstance {
  const schema = VST_PLUGIN_CATALOG.find((item) => item.type === type) ?? VST_PLUGIN_CATALOG[0];
  const params: Record<string, number> = {};
  schema.params.forEach((p) => {
    params[p.key] = p.defaultValue;
  });

  return {
    instanceId: `vst-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: schema.type,
    name: schema.name,
    enabled: true,
    params,
  };
}
