using System;
using System.Runtime.CompilerServices;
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
        private readonly object _paramLock = new();

        private float _preampDb = 0f;
        private float _qFactor = 4.0f;
        private bool _eqBypassed = false;
        private float _stereoWidth = 1.0f;
        private float _balance = 0.0f;
        private bool _monoSum = false;
        private float _tubeDriveDb = 0f;
        private float _tubeMix = 0f;

        // Smoothed per-sample states to eliminate zipper noise / clicks on slider movement
        private float _smoothPreampLin = 1.0f;
        private float _smoothTubeMix = 0.0f;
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
            int sr = WaveFormat.SampleRate;
            for (int i = 0; i < 30; i++)
            {
                _leftFilters[i] = BiQuadFilter.PeakingEQ(sr, IsoFrequencies[i], _qFactor, 0f);
                _rightFilters[i] = BiQuadFilter.PeakingEQ(sr, IsoFrequencies[i], _qFactor, 0f);
            }
        }

        public void SetBandGain(int index, float gainDb)
        {
            if (index < 0 || index >= 30) return;
            lock (_paramLock)
            {
                _bandGainsDb[index] = Math.Clamp(gainDb, -15f, 15f);
                // Update coefficients in-place so filter state (x1,x2,y1,y2) is preserved with zero clicks
                int sr = WaveFormat.SampleRate;
                _leftFilters[index].SetPeakingEq(sr, IsoFrequencies[index], _qFactor, _bandGainsDb[index]);
                _rightFilters[index].SetPeakingEq(sr, IsoFrequencies[index], _qFactor, _bandGainsDb[index]);
            }
        }

        public void SetPreamp(float preampDb)
        {
            lock (_paramLock) _preampDb = Math.Clamp(preampDb, -15f, 15f);
        }

        public void SetQFactor(float q)
        {
            lock (_paramLock)
            {
                _qFactor = Math.Clamp(q, 0.7f, 6.5f);
                int sr = WaveFormat.SampleRate;
                for (int i = 0; i < 30; i++)
                {
                    _leftFilters[i].SetPeakingEq(sr, IsoFrequencies[i], _qFactor, _bandGainsDb[i]);
                    _rightFilters[i].SetPeakingEq(sr, IsoFrequencies[i], _qFactor, _bandGainsDb[i]);
                }
            }
        }

        public void SetEqBypass(bool bypassed)
        {
            lock (_paramLock) _eqBypassed = bypassed;
        }

        public void SetStereoOptions(float widthPercent, float balance, bool monoSum)
        {
            lock (_paramLock)
            {
                _stereoWidth = Math.Clamp(widthPercent / 100f, 0f, 2f);
                _balance = Math.Clamp(balance / 100f, -1f, 1f);
                _monoSum = monoSum;
            }
        }

        public void SetTubeVst(float driveDb, float mixPercent)
        {
            lock (_paramLock)
            {
                _tubeDriveDb = Math.Clamp(driveDb, 0f, 18f);
                _tubeMix = Math.Clamp(mixPercent / 100f, 0f, 1f);
            }
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static float FlushDenormal(float x)
        {
            if (!float.IsFinite(x) || MathF.Abs(x) < 1e-18f) return 0f;
            return x;
        }

        public int Read(float[] buffer, int offset, int count)
        {
            int read = _source.Read(buffer, offset, count);
            if (read == 0) return 0;

            int channels = WaveFormat.Channels;
            int sr = WaveFormat.SampleRate;

            // Snapshot scalar parameters quickly so audio loop never blocks UI thread
            bool eqBypassed, monoSum, limiterEnabled, softClip;
            float targetPreampLin, width, balance, tubeDriveDb, targetTubeMix;
            float threshDb, ceilDb, attackMs, releaseMs;

            lock (_paramLock)
            {
                eqBypassed = _eqBypassed;
                targetPreampLin = eqBypassed ? 1f : MathF.Pow(10f, _preampDb / 20f);
                width = _stereoWidth;
                balance = _balance;
                monoSum = _monoSum;
                tubeDriveDb = _tubeDriveDb;
                targetTubeMix = _tubeMix;
                limiterEnabled = Limiter.Enabled;
                threshDb = Limiter.ThresholdDb;
                ceilDb = Limiter.CeilingDb;
                attackMs = Limiter.AttackMs;
                releaseMs = Limiter.ReleaseMs;
                softClip = Limiter.SoftClip;
            }

            float threshLin = MathF.Pow(10f, threshDb / 20f);
            float ceilLin = MathF.Pow(10f, ceilDb / 20f);
            float attackCoef = MathF.Exp(-1f / (Math.Max(0.2f, attackMs) * 0.001f * sr));
            float releaseCoef = MathF.Exp(-1f / (Math.Max(5f, releaseMs) * 0.001f * sr));
            float paramSmooth = 1f - MathF.Exp(-1f / (0.008f * sr));

            float w = monoSum ? 0f : width;
            float lBal = balance > 0f ? 1f - balance : 1f;
            float rBal = balance < 0f ? 1f + balance : 1f;
            float tubeK = 1f + tubeDriveDb * 0.4f;
            float tubeInvTanhK = 1f / MathF.Tanh(tubeK);

            float maxL = 0f, maxR = 0f;
            float minGainRed = 1f;

            for (int i = offset; i < offset + read; i += channels)
            {
                _smoothPreampLin += (targetPreampLin - _smoothPreampLin) * paramSmooth;
                _smoothTubeMix += (targetTubeMix - _smoothTubeMix) * paramSmooth;

                float l = buffer[i] * _smoothPreampLin;
                float r = channels > 1 ? buffer[i + 1] * _smoothPreampLin : l;

                // 1. 30-Band Peaking EQ (zero-allocation in-place biquads, skipping flat 0dB bands)
                if (!eqBypassed)
                {
                    for (int b = 0; b < 30; b++)
                    {
                        if (MathF.Abs(_bandGainsDb[b]) > 0.01f)
                        {
                            l = FlushDenormal(_leftFilters[b].Transform(l));
                            r = FlushDenormal(_rightFilters[b].Transform(r));
                        }
                    }
                }

                // 2. Stereo Matrix (Mid/Side Width + Mono + Balance)
                float mid = 0.5f * (l + r);
                float side = 0.5f * (l - r) * w;
                l = (mid + side) * lBal;
                r = (mid - side) * rBal;

                // 3. Built-in VST Saturator Stage (smoothed mix)
                if (_smoothTubeMix > 0.001f && tubeDriveDb > 0.05f)
                {
                    float wetL = MathF.Tanh(l * tubeK) * tubeInvTanhK;
                    float wetR = MathF.Tanh(r * tubeK) * tubeInvTanhK;
                    l = l * (1f - _smoothTubeMix) + wetL * _smoothTubeMix;
                    r = r * (1f - _smoothTubeMix) + wetR * _smoothTubeMix;
                }

                // 4. DSP Limiter + Soft-Clip Ceiling
                if (limiterEnabled)
                {
                    float peak = MathF.Max(MathF.Abs(l), MathF.Abs(r));
                    float targetGain = peak > threshLin ? (threshLin / peak) : 1.0f;
                    float coef = targetGain < _limiterEnvelope ? attackCoef : releaseCoef;
                    _limiterEnvelope = coef * _limiterEnvelope + (1f - coef) * targetGain;

                    l *= _limiterEnvelope;
                    r *= _limiterEnvelope;
                    if (_limiterEnvelope < minGainRed) minGainRed = _limiterEnvelope;

                    if (softClip)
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

            return read;
        }
    }
}
