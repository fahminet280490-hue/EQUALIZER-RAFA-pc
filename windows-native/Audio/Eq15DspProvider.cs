using System;
using NAudio.Dsp;
using NAudio.Wave;

namespace WinAudioEQ15.Audio
{
    public sealed class LimiterConfig
    {
        public bool Enabled { get; set; } = true;
        public float ThresholdDb { get; set; } = -3.0f;
        public float CeilingDb { get; set; } = -0.3f;
        public float AttackMs { get; set; } = 2.0f;
        public float ReleaseMs { get; set; } = 120.0f;
        public bool SoftClip { get; set; } = true;
    }

    public sealed class Eq15DspProvider : ISampleProvider
    {
        public static readonly float[] IsoFrequencies =
        {
            25f, 31.5f, 40f, 50f, 63f, 80f, 100f, 125f, 160f, 200f,
            250f, 315f, 400f, 500f, 630f, 800f, 1000f, 1250f, 1600f, 2000f,
            2500f, 3150f, 4000f, 5000f, 6300f, 8000f, 10000f, 12500f, 16000f, 20000f
        };

        private readonly ISampleProvider _source;
        private readonly BiQuadFilter[] _leftFilters = new BiQuadFilter[30];
        private readonly BiQuadFilter[] _rightFilters = new BiQuadFilter[30];
        private readonly float[] _bandGainsDb = new float[30];
        private readonly object _dspLock = new();

        private float _preampDb = 0f;
        private float _qFactor = 4.0f;
        private bool _eqBypassed = false;
        private float _stereoWidth = 1.0f;
        private float _balance = 0.0f;
        private bool _monoSum = false;
        private float _tubeDriveDb = 0f;
        private float _tubeMix = 0f;

        private float _limiterEnvelope = 1.0f;
        public LimiterConfig Limiter { get; } = new();

        // Telemetry for UI Meters
        public float LeftPeakDb { get; private set; } = -72f;
        public float RightPeakDb { get; private set; } = -72f;
        public float GainReductionDb { get; private set; } = 0f;

        public WaveFormat WaveFormat => _source.WaveFormat;

        public Eq15DspProvider(ISampleProvider source)
        {
            _source = source ?? throw new ArgumentNullException(nameof(source));
            RebuildFilters();
        }

        public void SetBandGain(int index, float gainDb)
        {
            if (index < 0 || index >= 30) return;
            lock (_dspLock)
            {
                _bandGainsDb[index] = Math.Clamp(gainDb, -15f, 15f);
                UpdateFilterAt(index);
            }
        }

        public void SetPreamp(float preampDb)
        {
            lock (_dspLock) _preampDb = Math.Clamp(preampDb, -15f, 15f);
        }

        public void SetQFactor(float q)
        {
            lock (_dspLock)
            {
                _qFactor = Math.Clamp(q, 0.7f, 6.5f);
                RebuildFilters();
            }
        }

        public void SetEqBypass(bool bypassed)
        {
            lock (_dspLock) _eqBypassed = bypassed;
        }

        public void SetStereoOptions(float widthPercent, float balance, bool monoSum)
        {
            lock (_dspLock)
            {
                _stereoWidth = Math.Clamp(widthPercent / 100f, 0f, 2f);
                _balance = Math.Clamp(balance / 100f, -1f, 1f);
                _monoSum = monoSum;
            }
        }

        public void SetTubeVst(float driveDb, float mixPercent)
        {
            lock (_dspLock)
            {
                _tubeDriveDb = Math.Clamp(driveDb, 0f, 18f);
                _tubeMix = Math.Clamp(mixPercent / 100f, 0f, 1f);
            }
        }

        private void RebuildFilters()
        {
            for (int i = 0; i < 30; i++)
            {
                UpdateFilterAt(i);
            }
        }

        private void UpdateFilterAt(int i)
        {
            int sr = WaveFormat.SampleRate;
            float gain = _bandGainsDb[i];
            _leftFilters[i] = BiQuadFilter.PeakingEQ(sr, IsoFrequencies[i], _qFactor, gain);
            _rightFilters[i] = BiQuadFilter.PeakingEQ(sr, IsoFrequencies[i], _qFactor, gain);
        }

        public int Read(float[] buffer, int offset, int count)
        {
            int read = _source.Read(buffer, offset, count);
            if (read == 0) return 0;

            int channels = WaveFormat.Channels;
            int sr = WaveFormat.SampleRate;

            lock (_dspLock)
            {
                float preampLin = _eqBypassed ? 1f : MathF.Pow(10f, _preampDb / 20f);
                float threshLin = MathF.Pow(10f, Limiter.ThresholdDb / 20f);
                float ceilLin = MathF.Pow(10f, Limiter.CeilingDb / 20f);
                float attackCoef = MathF.Exp(-1f / (Math.Max(0.2f, Limiter.AttackMs) * 0.001f * sr));
                float releaseCoef = MathF.Exp(-1f / (Math.Max(5f, Limiter.ReleaseMs) * 0.001f * sr));

                float maxL = 0f, maxR = 0f;
                float minGainRed = 1f;

                for (int i = offset; i < offset + read; i += channels)
                {
                    float l = buffer[i] * preampLin;
                    float r = channels > 1 ? buffer[i + 1] * preampLin : l;

                    // 1. 30-Band Peaking EQ
                    if (!_eqBypassed)
                    {
                        for (int b = 0; b < 30; b++)
                        {
                            if (MathF.Abs(_bandGainsDb[b]) > 0.01f)
                            {
                                l = _leftFilters[b].Transform(l);
                                r = _rightFilters[b].Transform(r);
                            }
                        }
                    }

                    // 2. Stereo Matrix (Mid/Side Width + Mono + Balance)
                    float w = _monoSum ? 0f : _stereoWidth;
                    float mid = 0.5f * (l + r);
                    float side = 0.5f * (l - r) * w;
                    l = mid + side;
                    r = mid - side;

                    if (_balance > 0f) l *= 1f - _balance;
                    else if (_balance < 0f) r *= 1f + _balance;

                    // 3. Built-in VST Saturator Stage
                    if (_tubeMix > 0.001f && _tubeDriveDb > 0.05f)
                    {
                        float k = 1f + _tubeDriveDb * 0.4f;
                        float wetL = MathF.Tanh(l * k) / MathF.Tanh(k);
                        float wetR = MathF.Tanh(r * k) / MathF.Tanh(k);
                        l = l * (1f - _tubeMix) + wetL * _tubeMix;
                        r = r * (1f - _tubeMix) + wetR * _tubeMix;
                    }

                    // 4. DSP Limiter + Soft-Clip Ceiling
                    if (Limiter.Enabled)
                    {
                        float peak = MathF.Max(MathF.Abs(l), MathF.Abs(r));
                        float targetGain = peak > threshLin ? (threshLin / peak) : 1.0f;
                        float coef = targetGain < _limiterEnvelope ? attackCoef : releaseCoef;
                        _limiterEnvelope = coef * _limiterEnvelope + (1f - coef) * targetGain;

                        l *= _limiterEnvelope;
                        r *= _limiterEnvelope;
                        if (_limiterEnvelope < minGainRed) minGainRed = _limiterEnvelope;

                        if (Limiter.SoftClip)
                        {
                            l = MathF.Tanh((l * 1.15f) / ceilLin) * ceilLin;
                            r = MathF.Tanh((r * 1.15f) / ceilLin) * ceilLin;
                        }
                        l = Math.Clamp(l, -ceilLin, ceilLin);
                        r = Math.Clamp(r, -ceilLin, ceilLin);
                    }

                    if (MathF.Abs(l) > maxL) maxL = MathF.Abs(l);
                    if (MathF.Abs(r) > maxR) maxR = MathF.Abs(r);

                    buffer[i] = l;
                    if (channels > 1) buffer[i + 1] = r;
                }

                LeftPeakDb = maxL > 1e-5f ? 20f * MathF.Log10(maxL) : -72f;
                RightPeakDb = maxR > 1e-5f ? 20f * MathF.Log10(maxR) : -72f;
                GainReductionDb = minGainRed < 0.999f ? 20f * MathF.Log10(minGainRed) : 0f;
            }

            return read;
        }
    }
}
