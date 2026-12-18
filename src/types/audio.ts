export const EQ_FREQUENCIES = [
  25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200,
  250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000,
  2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000,
] as const;

export const EQ_FREQUENCY_LABELS = [
  '25', '31', '40', '50', '63', '80', '100', '125', '160', '200',
  '250', '315', '400', '500', '630', '800', '1k', '1.2k', '1.6k', '2k',
  '2.5k', '3.1k', '4k', '5k', '6.3k', '8k', '10k', '12k', '16k', '20k',
] as const;

export type AudioSourceType = 'synth_pad' | 'pink_noise' | 'sub_pulse' | 'sweep' | 'file' | 'capture';

export interface LimiterSettings {
  enabled: boolean;
  threshold: number; // -24 to 0 dB
  ceiling: number; // -6 to 0 dB
  release: number; // 10 to 1000 ms
  attack: number; // 0.5 to 50 ms
  ratio: number; // 4, 8, 12, 20
  knee: number; // 0 to 12 dB
  softClip: boolean;
  autoMakeup: boolean;
}

export interface OutputControlSettings {
  masterVolume: number; // 0 to 100 (%)
  muted: boolean;
  balance: number; // -100 (L) to +100 (R)
  stereoWidth: number; // 0 (Mono) to 200 (Wide), 100 = normal
  monoSum: boolean;
  swapChannels: boolean;
  selectedDeviceId: string;
}

export interface EqPreset {
  id: string;
  name: string;
  category: 'built-in' | 'custom';
  description: string;
  preampDb: number;
  qFactor: number;
  bands: number[]; // length 15, -15 to +15 dB
  limiter: LimiterSettings;
  stereoWidth?: number;
  updatedAt: number;
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
}

export interface TelemetrySnapshot {
  leftPeakDb: number;
  rightPeakDb: number;
  leftRmsDb: number;
  rightRmsDb: number;
  leftHoldDb: number;
  rightHoldDb: number;
  gainReductionDb: number;
  clipped: boolean;
  sampleRate: number;
  latencyMs: number;
}

export type BuiltinVstType =
  | 'tube_saturator'
  | 'sub_exciter'
  | 'studio_reverb'
  | 'tape_delay'
  | 'stereo_chorus'
  | 'master_filter';

export interface VstPluginInstance {
  instanceId: string;
  type: BuiltinVstType;
  name: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface ExternalVstEntry {
  id: string;
  name: string;
  dllPath: string;
  enabled: boolean;
  paramsString: string;
}

