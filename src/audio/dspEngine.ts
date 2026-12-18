import { AudioSourceType, EQ_FREQUENCIES, LimiterSettings, OutputControlSettings, TelemetrySnapshot } from '../types/audio';

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

function gainToDb(gain: number): number {
  if (gain <= 0.00001) return -72;
  return Math.max(-72, 20 * Math.log10(gain));
}

function makeSoftClipCurve(enabled: boolean, ceilingDb: number): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const ceilingLin = dbToGain(ceilingDb);

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    if (!enabled) {
      // Hard brickwall clamp at ceiling
      curve[i] = Math.max(-ceilingLin, Math.min(ceilingLin, x));
    } else {
      // Smooth tanh soft saturation scaled to ceiling
      const drive = 1.25;
      const shaped = Math.tanh((x * drive) / ceilingLin) * ceilingLin;
      curve[i] = Math.max(-ceilingLin, Math.min(ceilingLin, shaped));
    }
  }
  return curve;
}

export class WinAudioDspEngine {
  private ctx: AudioContext | null = null;
  private initialized = false;

  // Source management
  private sourceGain!: GainNode;
  private audioEl: HTMLAudioElement | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;
  private activeStreamSource: MediaStreamAudioSourceNode | null = null;
  private activeCaptureStream: MediaStream | null = null;
  private synthNodes: AudioNode[] = [];
  private synthInterval: number | null = null;
  private currentSourceType: AudioSourceType = 'synth_pad';
  private isPlaying = false;

  // DSP Chain nodes
  private preampNode!: GainNode;
  private preAnalyser!: AnalyserNode;
  private eqFilters: BiquadFilterNode[] = [];
  private splitterMatrix!: ChannelSplitterNode;
  private mergerMatrix!: ChannelMergerNode;
  private leftGain!: GainNode;
  private rightGain!: GainNode;
  private midLeftGain!: GainNode;
  private midRightGain!: GainNode;
  private crossLtoR!: GainNode;
  private crossRtoL!: GainNode;
  private limiterDriveNode!: GainNode;
  private compressorNode!: DynamicsCompressorNode;
  private softClipperNode!: WaveShaperNode;
  private ceilingNode!: GainNode;
  private masterGainNode!: GainNode;
  private postAnalyser!: AnalyserNode;

  // Stereo metering nodes
  private meterSplitter!: ChannelSplitterNode;
  private leftMeterAnalyser!: AnalyserNode;
  private rightMeterAnalyser!: AnalyserNode;

  // Sink routing for non-default Windows output devices
  private sinkAudioEl: HTMLAudioElement | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private usingStreamDest = false;

  // Reusable typed arrays for zero-GC 60fps metering
  private preFreqData = new Uint8Array(2048);
  private postFreqData = new Uint8Array(2048);
  private leftTimeData = new Float32Array(1024);
  private rightTimeData = new Float32Array(1024);
  private leftHoldDb = -72;
  private rightHoldDb = -72;
  private holdResetCounter = 0;
  private clippedFlag = false;

  // Cached DSP parameters
  private eqBypassed = false;
  private bands = new Array(15).fill(0);
  private qFactor = 1.4;
  private preampDb = 0;
  private limiterSettings: LimiterSettings = {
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
  private outputSettings: OutputControlSettings = {
    masterVolume: 82,
    muted: false,
    balance: 0,
    stereoWidth: 100,
    monoSum: false,
    swapChannels: false,
    selectedDeviceId: 'default',
  };

  public getIsInitialized(): boolean {
    return this.initialized;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public getAudioElement(): HTMLAudioElement | null {
    return this.audioEl;
  }

  public async init(): Promise<void> {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });

    this.sourceGain = this.ctx.createGain();
    this.sourceGain.gain.value = 0.85;

    this.preampNode = this.ctx.createGain();
    this.preAnalyser = this.ctx.createAnalyser();
    this.preAnalyser.fftSize = 4096;
    this.preAnalyser.smoothingTimeConstant = 0.78;
    this.preFreqData = new Uint8Array(this.preAnalyser.frequencyBinCount);

    // 15-Band Peaking EQ Filters
    this.eqFilters = EQ_FREQUENCIES.map((freq) => {
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = this.qFactor;
      filter.gain.value = 0;
      return filter;
    });

    // Stereo Matrix (Width, Balance, Mono, Swap)
    this.splitterMatrix = this.ctx.createChannelSplitter(2);
    this.mergerMatrix = this.ctx.createChannelMerger(2);
    this.leftGain = this.ctx.createGain();
    this.rightGain = this.ctx.createGain();
    this.midLeftGain = this.ctx.createGain();
    this.midRightGain = this.ctx.createGain();
    this.crossLtoR = this.ctx.createGain();
    this.crossRtoL = this.ctx.createGain();

    // Limiter & Dynamics stage
    this.limiterDriveNode = this.ctx.createGain();
    this.compressorNode = this.ctx.createDynamicsCompressor();
    this.softClipperNode = this.ctx.createWaveShaper();
    this.softClipperNode.oversample = '2x';
    this.ceilingNode = this.ctx.createGain();

    // Master Output & Analysers
    this.masterGainNode = this.ctx.createGain();
    this.postAnalyser = this.ctx.createAnalyser();
    this.postAnalyser.fftSize = 4096;
    this.postAnalyser.smoothingTimeConstant = 0.78;
    this.postFreqData = new Uint8Array(this.postAnalyser.frequencyBinCount);

    this.meterSplitter = this.ctx.createChannelSplitter(2);
    this.leftMeterAnalyser = this.ctx.createAnalyser();
    this.leftMeterAnalyser.fftSize = 1024;
    this.rightMeterAnalyser = this.ctx.createAnalyser();
    this.rightMeterAnalyser.fftSize = 1024;

    // Connect chain: sourceGain -> preampNode -> preAnalyser -> eqFilters[0..14]
    this.sourceGain.connect(this.preampNode);
    this.preampNode.connect(this.preAnalyser);

    let prev: AudioNode = this.preAnalyser;
    for (const filter of this.eqFilters) {
      prev.connect(filter);
      prev = filter;
    }

    // Connect EQ end -> Stereo Matrix
    prev.connect(this.splitterMatrix);
    // Direct L/R paths
    this.splitterMatrix.connect(this.midLeftGain, 0);
    this.splitterMatrix.connect(this.midRightGain, 1);
    // Cross L/R paths for Stereo Width & Mono Sum
    this.splitterMatrix.connect(this.crossLtoR, 0);
    this.splitterMatrix.connect(this.crossRtoL, 1);

    this.midLeftGain.connect(this.leftGain);
    this.crossRtoL.connect(this.leftGain);
    this.midRightGain.connect(this.rightGain);
    this.crossLtoR.connect(this.rightGain);

    this.leftGain.connect(this.mergerMatrix, 0, 0);
    this.rightGain.connect(this.mergerMatrix, 0, 1);

    // Stereo Matrix -> Limiter Drive -> Compressor -> Soft Clipper -> Ceiling -> Master Gain -> Post Analyser
    this.mergerMatrix.connect(this.limiterDriveNode);
    this.limiterDriveNode.connect(this.compressorNode);
    this.compressorNode.connect(this.softClipperNode);
    this.softClipperNode.connect(this.ceilingNode);
    this.ceilingNode.connect(this.masterGainNode);
    this.masterGainNode.connect(this.postAnalyser);

    // Connect Stereo Peak Meters
    this.postAnalyser.connect(this.meterSplitter);
    this.meterSplitter.connect(this.leftMeterAnalyser, 0);
    this.meterSplitter.connect(this.rightMeterAnalyser, 1);

    // Connect to destination
    this.postAnalyser.connect(this.ctx.destination);

    // Prepare HTML audio element for user file playback
    this.audioEl = document.createElement('audio');
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.loop = true;
    this.mediaElementSource = this.ctx.createMediaElementSource(this.audioEl);
    this.mediaElementSource.connect(this.sourceGain);

    this.initialized = true;
    this.applyAllParameters();
  }

  public async resume(): Promise<void> {
    if (!this.initialized) {
      await this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public setEqParameters(bands: number[], preampDb: number, qFactor: number, bypassed: boolean): void {
    this.bands = [...bands];
    this.preampDb = preampDb;
    this.qFactor = qFactor;
    this.eqBypassed = bypassed;

    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    this.preampNode.gain.setTargetAtTime(bypassed ? 1 : dbToGain(preampDb), now, 0.015);
    this.eqFilters.forEach((filter, idx) => {
      filter.Q.setTargetAtTime(qFactor, now, 0.015);
      filter.gain.setTargetAtTime(bypassed ? 0 : (bands[idx] ?? 0), now, 0.015);
    });
  }

  public setLimiterSettings(settings: LimiterSettings): void {
    this.limiterSettings = { ...settings };
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (settings.enabled) {
      // Auto makeup compensates gently when threshold is pulled down
      const makeupDb = settings.autoMakeup ? Math.min(9, Math.abs(settings.threshold) * 0.45) : 0;
      this.limiterDriveNode.gain.setTargetAtTime(dbToGain(makeupDb), now, 0.02);
      this.compressorNode.threshold.setTargetAtTime(settings.threshold, now, 0.015);
      this.compressorNode.knee.setTargetAtTime(settings.knee, now, 0.015);
      this.compressorNode.ratio.setTargetAtTime(settings.ratio, now, 0.015);
      this.compressorNode.attack.setTargetAtTime(settings.attack / 1000, now, 0.015);
      this.compressorNode.release.setTargetAtTime(settings.release / 1000, now, 0.015);
      this.softClipperNode.curve = makeSoftClipCurve(settings.softClip, settings.ceiling);
      this.ceilingNode.gain.setTargetAtTime(dbToGain(settings.ceiling), now, 0.015);
    } else {
      // Bypass limiter cleanly
      this.limiterDriveNode.gain.setTargetAtTime(1, now, 0.02);
      this.compressorNode.threshold.setTargetAtTime(0, now, 0.02);
      this.compressorNode.ratio.setTargetAtTime(1, now, 0.02);
      this.softClipperNode.curve = null;
      this.ceilingNode.gain.setTargetAtTime(1, now, 0.02);
    }
  }

  public setOutputSettings(settings: OutputControlSettings): void {
    const prevDeviceId = this.outputSettings.selectedDeviceId;
    this.outputSettings = { ...settings };
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Master Volume (perceptual logarithmic taper)
    const normalized = settings.muted ? 0 : Math.pow(settings.masterVolume / 100, 1.8);
    this.masterGainNode.gain.setTargetAtTime(normalized, now, 0.015);

    // Stereo Width & Mono & Swap Matrix
    const w = settings.monoSum ? 0 : settings.stereoWidth / 100; // 0 = mono, 1 = normal, 2 = ultra wide
    const midCoef = 0.5 * (1 + w);
    const sideCoef = 0.5 * (1 - w);

    if (settings.swapChannels) {
      this.midLeftGain.gain.setTargetAtTime(sideCoef, now, 0.02);
      this.crossRtoL.gain.setTargetAtTime(midCoef, now, 0.02);
      this.midRightGain.gain.setTargetAtTime(sideCoef, now, 0.02);
      this.crossLtoR.gain.setTargetAtTime(midCoef, now, 0.02);
    } else {
      this.midLeftGain.gain.setTargetAtTime(midCoef, now, 0.02);
      this.crossRtoL.gain.setTargetAtTime(sideCoef, now, 0.02);
      this.midRightGain.gain.setTargetAtTime(midCoef, now, 0.02);
      this.crossLtoR.gain.setTargetAtTime(sideCoef, now, 0.02);
    }

    // Balance (-100..+100)
    const bal = settings.balance / 100;
    const lBal = bal > 0 ? 1 - bal : 1;
    const rBal = bal < 0 ? 1 + bal : 1;
    this.leftGain.gain.setTargetAtTime(lBal, now, 0.02);
    this.rightGain.gain.setTargetAtTime(rBal, now, 0.02);

    if (settings.selectedDeviceId !== prevDeviceId) {
      void this.routeOutputDevice(settings.selectedDeviceId);
    }
  }

  public async routeOutputDevice(deviceId: string): Promise<{ ok: boolean; method: string; error?: string }> {
    if (!this.initialized || !this.ctx) {
      return { ok: false, method: 'uninitialized' };
    }

    const ctxWithSink = this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (typeof ctxWithSink.setSinkId === 'function') {
      try {
        if (this.usingStreamDest && this.sinkAudioEl) {
          this.postAnalyser.disconnect();
          this.postAnalyser.connect(this.meterSplitter);
          this.postAnalyser.connect(this.ctx.destination);
          this.sinkAudioEl.pause();
          this.usingStreamDest = false;
        }
        await ctxWithSink.setSinkId(deviceId === 'default' ? '' : deviceId);
        return { ok: true, method: 'AudioContext.setSinkId' };
      } catch (err) {
        return { ok: false, method: 'AudioContext.setSinkId', error: (err as Error).message };
      }
    }

    // Fallback via MediaStreamAudioDestinationNode + HTMLAudioElement.setSinkId
    try {
      if (!this.streamDest) {
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.sinkAudioEl = document.createElement('audio');
        this.sinkAudioEl.srcObject = this.streamDest.stream;
        this.sinkAudioEl.autoplay = true;
      }
      const sinkEl = this.sinkAudioEl as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      if (typeof sinkEl.setSinkId === 'function') {
        if (!this.usingStreamDest) {
          this.postAnalyser.disconnect(this.ctx.destination);
          this.postAnalyser.connect(this.streamDest);
          this.usingStreamDest = true;
        }
        await sinkEl.setSinkId(deviceId);
        await this.sinkAudioEl!.play();
        return { ok: true, method: 'HTMLAudioElement.setSinkId' };
      }
      return { ok: false, method: 'unsupported', error: 'Browser tidak mendukung pemilihan output device (setSinkId).' };
    } catch (err) {
      return { ok: false, method: 'fallback', error: (err as Error).message };
    }
  }

  private applyAllParameters(): void {
    this.setEqParameters(this.bands, this.preampDb, this.qFactor, this.eqBypassed);
    this.setLimiterSettings(this.limiterSettings);
    this.setOutputSettings(this.outputSettings);
  }

  public stopAllSources(): void {
    if (this.synthInterval !== null) {
      window.clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
    this.synthNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.synthNodes = [];

    if (this.audioEl) {
      this.audioEl.pause();
    }
    if (this.activeStreamSource) {
      try {
        this.activeStreamSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeStreamSource = null;
    }
    if (this.activeCaptureStream) {
      this.activeCaptureStream.getTracks().forEach((t) => t.stop());
      this.activeCaptureStream = null;
    }
    this.isPlaying = false;
  }

  public async startTestSignal(type: Exclude<AudioSourceType, 'file' | 'capture'>): Promise<void> {
    await this.resume();
    this.stopAllSources();
    if (!this.ctx) return;
    this.currentSourceType = type;

    if (type === 'pink_noise') {
      const bufferSize = this.ctx.sampleRate * 4;
      const buffer = this.ctx.createBuffer(2, bufferSize, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const output = buffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.sourceGain);
      src.start();
      this.synthNodes.push(src);
    } else if (type === 'sweep') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      gain.gain.value = 0.32;
      osc.connect(gain);
      gain.connect(this.sourceGain);
      const scheduleSweep = () => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        osc.frequency.cancelScheduledValues(now);
        osc.frequency.setValueAtTime(24, now);
        osc.frequency.exponentialRampToValueAtTime(16000, now + 5.5);
      };
      osc.start();
      scheduleSweep();
      this.synthInterval = window.setInterval(scheduleSweep, 5600);
      this.synthNodes.push(osc, gain);
    } else if (type === 'sub_pulse') {
      // Rhythmic sub bass + hi-hat pulse to clearly trigger EQ & Limiter GR
      const triggerPulse = () => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const kickOsc = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(125, now);
        kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        kickGain.gain.setValueAtTime(0.85, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        kickOsc.connect(kickGain);
        kickGain.connect(this.sourceGain);
        kickOsc.start(now);
        kickOsc.stop(now + 0.38);

        // Bright harmonic click at 3kHz/8kHz on offbeat
        const hatOsc = this.ctx.createOscillator();
        const hatGain = this.ctx.createGain();
        hatOsc.type = 'triangle';
        hatOsc.frequency.setValueAtTime(3400, now + 0.25);
        hatGain.gain.setValueAtTime(0.001, now);
        hatGain.gain.setValueAtTime(0.22, now + 0.25);
        hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.33);
        hatOsc.connect(hatGain);
        hatGain.connect(this.sourceGain);
        hatOsc.start(now + 0.24);
        hatOsc.stop(now + 0.35);
      };
      triggerPulse();
      this.synthInterval = window.setInterval(triggerPulse, 500);
    } else if (type === 'synth_pad') {
      // Rich wide stereo chord pad spanning 55Hz - 8kHz so all 15 EQ bands show real response
      const freqs = [55, 110, 164.81, 220, 329.63, 493.88, 659.25, 1318.5];
      const masterPad = this.ctx.createGain();
      masterPad.gain.value = 0.14;
      masterPad.connect(this.sourceGain);
      this.synthNodes.push(masterPad);

      freqs.forEach((f, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const panner = this.ctx.createStereoPanner();
        const lp = this.ctx.createBiquadFilter();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (idx - 3.5) * 4.5;
        panner.pan.value = ((idx % 2 === 0 ? -1 : 1) * (0.2 + (idx / freqs.length) * 0.55));
        lp.type = 'lowpass';
        lp.frequency.value = 6500;
        const vGain = this.ctx.createGain();
        vGain.gain.value = idx < 2 ? 0.45 : 0.22;

        osc.connect(lp);
        lp.connect(vGain);
        vGain.connect(panner);
        panner.connect(masterPad);
        osc.start();
        this.synthNodes.push(osc, lp, vGain, panner);
      });
    }

    this.isPlaying = true;
  }

  public async loadAndPlayFile(url: string): Promise<void> {
    await this.resume();
    this.stopAllSources();
    if (!this.audioEl) return;
    this.currentSourceType = 'file';
    this.audioEl.src = url;
    await this.audioEl.play();
    this.isPlaying = true;
  }

  public async toggleFilePlayback(): Promise<boolean> {
    if (!this.audioEl || this.currentSourceType !== 'file') return false;
    await this.resume();
    if (this.audioEl.paused) {
      await this.audioEl.play();
      this.isPlaying = true;
    } else {
      this.audioEl.pause();
      this.isPlaying = false;
    }
    return this.isPlaying;
  }

  public async startCaptureSource(mode: 'mic' | 'system'): Promise<void> {
    await this.resume();
    this.stopAllSources();
    if (!this.ctx) return;

    let stream: MediaStream;
    if (mode === 'system') {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      // Stop video track immediately if only audio DSP is needed
      displayStream.getVideoTracks().forEach((t) => t.stop());
      if (displayStream.getAudioTracks().length === 0) {
        throw new Error('Tidak ada trek audio yang dibagikan. Centang "Share system/tab audio" saat memilih sumber.');
      }
      stream = displayStream;
    } else {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    }

    this.activeCaptureStream = stream;
    this.activeStreamSource = this.ctx.createMediaStreamSource(stream);
    this.activeStreamSource.connect(this.sourceGain);
    this.currentSourceType = 'capture';
    this.isPlaying = true;
  }

  public computeCombinedFrequencyResponse(frequencies: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
    const numPoints = frequencies.length;
    const totalDb = new Float32Array(new ArrayBuffer(numPoints * 4));
    const mag = new Float32Array(new ArrayBuffer(numPoints * 4));
    const phase = new Float32Array(new ArrayBuffer(numPoints * 4));

    if (!this.initialized || this.eqFilters.length === 0) {
      // Pure analytical fallback before AudioContext starts so curve is always visible & accurate
      const sr = 48000;
      const basePreamp = this.eqBypassed ? 0 : this.preampDb;
      totalDb.fill(basePreamp);
      if (!this.eqBypassed) {
        for (let b = 0; b < EQ_FREQUENCIES.length; b++) {
          const gainDb = this.bands[b] ?? 0;
          if (Math.abs(gainDb) < 0.01) continue;
          const f0 = EQ_FREQUENCIES[b];
          const A = Math.pow(10, gainDb / 40);
          const w0 = (2 * Math.PI * f0) / sr;
          const alpha = Math.sin(w0) / (2 * this.qFactor);
          const cosW0 = Math.cos(w0);
          const b0 = 1 + alpha * A;
          const b1 = -2 * cosW0;
          const b2 = 1 - alpha * A;
          const a0 = 1 + alpha / A;
          const a1 = -2 * cosW0;
          const a2 = 1 - alpha / A;

          for (let i = 0; i < numPoints; i++) {
            const w = (2 * Math.PI * frequencies[i]) / sr;
            const cosW = Math.cos(w);
            const cos2W = Math.cos(2 * w);
            const sinW = Math.sin(w);
            const sin2W = Math.sin(2 * w);
            const numRe = b0 + b1 * cosW + b2 * cos2W;
            const numIm = -(b1 * sinW + b2 * sin2W);
            const denRe = a0 + a1 * cosW + a2 * cos2W;
            const denIm = -(a1 * sinW + a2 * sin2W);
            const magSq = (numRe * numRe + numIm * numIm) / (denRe * denRe + denIm * denIm);
            totalDb[i] += 10 * Math.log10(Math.max(1e-12, magSq));
          }
        }
      }
      return totalDb;
    }

    totalDb.fill(this.eqBypassed ? 0 : this.preampDb);
    for (const filter of this.eqFilters) {
      filter.getFrequencyResponse(frequencies, mag, phase);
      for (let i = 0; i < numPoints; i++) {
        const db = 20 * Math.log10(Math.max(1e-6, mag[i]));
        totalDb[i] += db;
      }
    }
    return totalDb;
  }

  public getSpectrumData(postEq = true): Uint8Array | null {
    if (!this.initialized) return null;
    if (postEq) {
      this.postAnalyser.getByteFrequencyData(this.postFreqData);
      return this.postFreqData;
    }
    this.preAnalyser.getByteFrequencyData(this.preFreqData);
    return this.preFreqData;
  }

  public resetClip(): void {
    this.clippedFlag = false;
    this.leftHoldDb = -72;
    this.rightHoldDb = -72;
  }

  public getTelemetry(): TelemetrySnapshot {
    if (!this.initialized || !this.ctx) {
      return {
        leftPeakDb: -72,
        rightPeakDb: -72,
        leftRmsDb: -72,
        rightRmsDb: -72,
        leftHoldDb: -72,
        rightHoldDb: -72,
        gainReductionDb: 0,
        clipped: false,
        sampleRate: 48000,
        latencyMs: 0,
      };
    }

    this.leftMeterAnalyser.getFloatTimeDomainData(this.leftTimeData);
    this.rightMeterAnalyser.getFloatTimeDomainData(this.rightTimeData);

    let lPeak = 0;
    let rPeak = 0;
    let lSumSq = 0;
    let rSumSq = 0;

    for (let i = 0; i < this.leftTimeData.length; i++) {
      const lv = Math.abs(this.leftTimeData[i]);
      const rv = Math.abs(this.rightTimeData[i]);
      if (lv > lPeak) lPeak = lv;
      if (rv > rPeak) rPeak = rv;
      lSumSq += lv * lv;
      rSumSq += rv * rv;
    }

    const leftPeakDb = gainToDb(lPeak);
    const rightPeakDb = gainToDb(rPeak);
    const leftRmsDb = gainToDb(Math.sqrt(lSumSq / this.leftTimeData.length));
    const rightRmsDb = gainToDb(Math.sqrt(rSumSq / this.rightTimeData.length));

    if (leftPeakDb >= -0.05 || rightPeakDb >= -0.05) {
      this.clippedFlag = true;
    }

    this.holdResetCounter++;
    if (leftPeakDb > this.leftHoldDb) {
      this.leftHoldDb = leftPeakDb;
    } else if (this.holdResetCounter % 4 === 0) {
      this.leftHoldDb = Math.max(leftPeakDb, this.leftHoldDb - 0.8);
    }

    if (rightPeakDb > this.rightHoldDb) {
      this.rightHoldDb = rightPeakDb;
    } else if (this.holdResetCounter % 4 === 0) {
      this.rightHoldDb = Math.max(rightPeakDb, this.rightHoldDb - 0.8);
    }

    const reduction = this.limiterSettings.enabled ? Math.min(0, this.compressorNode.reduction) : 0;
    const latency = ((this.ctx.baseLatency ?? 0) + (this.ctx.outputLatency ?? 0)) * 1000;

    return {
      leftPeakDb,
      rightPeakDb,
      leftRmsDb,
      rightRmsDb,
      leftHoldDb: this.leftHoldDb,
      rightHoldDb: this.rightHoldDb,
      gainReductionDb: reduction,
      clipped: this.clippedFlag,
      sampleRate: this.ctx.sampleRate,
      latencyMs: Math.round(latency * 10) / 10,
    };
  }
}

export const dspEngine = new WinAudioDspEngine();
