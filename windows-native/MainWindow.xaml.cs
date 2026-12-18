using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Win32;
using NAudio.CoreAudioApi;
using NAudio.Wave;
using WinAudioEQ15.Audio;

namespace WinAudioEQ15
{
    public partial class MainWindow : Window
    {
        private readonly WasapiDeviceService _deviceService = new();
        private readonly Slider[] _eqSliders = new Slider[30];
        private readonly DispatcherTimer _meterTimer = new() { Interval = TimeSpan.FromMilliseconds(40) };

        private IWavePlayer? _output;
        private WasapiLoopbackCapture? _capture;
        private WaveStream? _audioReader;
        private Eq15DspProvider? _dsp;
        private string? _selectedDeviceId;

        private readonly Dictionary<string, float[]> _presets = new()
        {
            ["Flat (Referensi)"] = new float[30],
            ["Bass Boost & Sub Punch"] = new float[] { 4, 5, 6, 6, 5.5f, 4.5f, 3.5f, 2.5f, 1.5f, 0.5f, 0, -0.5f, -0.5f, -0.5f, 0, 0, 0, 0.5f, 0.5f, 1, 1.5f, 1.5f, 2, 2.5f, 2.5f, 2, 1.5f, 1, 0.5f, 0 },
            ["Vokal & Podcast Jernih"] = new float[] { -7, -6, -5, -4, -3, -2, -1.5f, -1, 0, 0.5f, 0.5f, 0, -1, -0.5f, 0.5f, 1, 2, 2.5f, 3.5f, 4, 4.5f, 4.5f, 4, 3, 2.5f, 1.5f, 1, 0, -1, -2 },
            ["Studio Warmth"] = new float[] { 1, 1.5f, 2, 2, 2, 1.5f, 1.5f, 1, 1, 0.5f, 0.5f, 0, -0.5f, -0.5f, -1, -0.5f, 0, 0.5f, 0.5f, 1, 1.5f, 2, 2.5f, 2.5f, 3, 3.5f, 3.5f, 3, 2.5f, 1.5f },
            ["Gaming FPS"] = new float[] { -5, -4.5f, -4, -3.5f, -3, -2, -1.5f, -1, -0.5f, 0, 0, 0, 0.5f, 1, 1.5f, 2, 2.5f, 3, 3.5f, 4.5f, 5, 5.5f, 6, 5.5f, 4.5f, 3, 2, 1, 0.5f, 0 },
        };

        public MainWindow()
        {
            InitializeComponent();
            BuildEqSliders();
            LoadDevices();
            LoadPresets();

            _meterTimer.Tick += (_, _) => UpdateTelemetry();
            _meterTimer.Start();
            Closed += (_, _) => CleanupAudio();
        }

        private void BuildEqSliders()
        {
            string[] labels = { "25", "31", "40", "50", "63", "80", "100", "125", "160", "200", "250", "315", "400", "500", "630", "800", "1k", "1.2k", "1.6k", "2k", "2.5k", "3.1k", "4k", "5k", "6.3k", "8k", "10k", "12k", "16k", "20k" };
            for (int i = 0; i < 30; i++)
            {
                int idx = i;
                var panel = new DockPanel { Margin = new Thickness(1) };
                var lbl = new TextBlock
                {
                    Text = labels[i],
                    FontSize = 9,
                    Foreground = Brushes.LightSlateGray,
                    HorizontalAlignment = HorizontalAlignment.Center
                };
                DockPanel.SetDock(lbl, Dock.Bottom);

                var slider = new Slider
                {
                    Orientation = Orientation.Vertical,
                    Minimum = -15,
                    Maximum = 15,
                    Value = 0,
                    HorizontalAlignment = HorizontalAlignment.Center
                };
                slider.ValueChanged += (_, e) => _dsp?.SetBandGain(idx, (float)e.NewValue);
                _eqSliders[i] = slider;

                panel.Children.Add(lbl);
                panel.Children.Add(slider);
                EqGrid.Children.Add(panel);
            }
        }

        private void LoadDevices()
        {
            var devices = _deviceService.GetPlaybackDevices();
            CmbDevices.ItemsSource = devices;
            CmbDevices.DisplayMemberPath = "Name";
            CmbDevices.SelectedValuePath = "Id";
            foreach (var d in devices)
            {
                if (d.IsDefault)
                {
                    CmbDevices.SelectedItem = d;
                    _selectedDeviceId = d.Id;
                    break;
                }
            }
            SldMasterVol.Value = _deviceService.GetMasterVolumeScalar(_selectedDeviceId) * 100.0;
        }

        private void LoadPresets()
        {
            LstPresets.ItemsSource = _presets.Keys;
            LstPresets.SelectedIndex = 0;
        }

        private void BtnLoadAudio_Click(object sender, RoutedEventArgs e)
        {
            var dlg = new OpenFileDialog { Filter = "Audio Files|*.mp3;*.wav;*.flac;*.aac;*.m4a" };
            if (dlg.ShowDialog() != true) return;

            CleanupAudio();
            var reader = new AudioFileReader(dlg.FileName);
            _audioReader = reader;
            _dsp = new Eq15DspProvider(reader);
            SyncAllParamsToDsp();

            var device = _deviceService.GetDeviceById(_selectedDeviceId);
            // Event-driven WASAPI shared mode with 12ms latency prevents jitter & crackling
            _output = new WasapiOut(device, AudioClientShareMode.Shared, true, 12);
            _output.Init(_dsp);
            _output.Play();
            BtnEngineToggle.Content = "Hentikan Audio";
        }

        private void BtnEngineToggle_Click(object sender, RoutedEventArgs e)
        {
            if (_output != null)
            {
                CleanupAudio();
                BtnEngineToggle.Content = "Mulai Loopback / Uji Audio";
                return;
            }

            // Capture live Windows loopback audio with bounded ultra-low-latency buffer
            _capture = new WasapiLoopbackCapture();
            var buffered = new BufferedWaveProvider(_capture.WaveFormat)
            {
                BufferDuration = TimeSpan.FromMilliseconds(120),
                DiscardOnBufferOverflow = true
            };
            _capture.DataAvailable += (_, args) =>
            {
                // Trim stale audio if buffer drifts > 28ms to keep latency consistently tiny
                if (buffered.BufferedDuration.TotalMilliseconds > 28)
                {
                    buffered.ClearBuffer();
                }
                buffered.AddSamples(args.Buffer, 0, args.BytesRecorded);
            };
            _capture.StartRecording();

            _dsp = new Eq15DspProvider(buffered.ToSampleProvider());
            SyncAllParamsToDsp();
            var device = _deviceService.GetDeviceById(_selectedDeviceId);
            _output = new WasapiOut(device, AudioClientShareMode.Shared, true, 12);
            _output.Init(_dsp);
            _output.Play();
            BtnEngineToggle.Content = "Hentikan Audio";
        }

        private void SyncAllParamsToDsp()
        {
            if (_dsp == null) return;
            for (int i = 0; i < 30; i++) _dsp.SetBandGain(i, (float)_eqSliders[i].Value);
            _dsp.SetEqBypass(ChkEqBypass.IsChecked == true);
            _dsp.SetTubeVst((float)SldTubeDrive.Value, (float)SldTubeMix.Value);
            _dsp.Limiter.Enabled = ChkLimiterEnabled.IsChecked == true;
            _dsp.Limiter.ThresholdDb = (float)SldThresh.Value;
            _dsp.Limiter.CeilingDb = (float)SldCeiling.Value;
            _dsp.Limiter.ReleaseMs = (float)SldRelease.Value;
        }

        private void CmbDevices_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            if (CmbDevices.SelectedItem is WindowsPlaybackDevice dev)
            {
                _selectedDeviceId = dev.Id;
                SldMasterVol.Value = _deviceService.GetMasterVolumeScalar(dev.Id) * 100.0;
            }
        }

        private void SldMasterVol_ValueChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
            => _deviceService.SetMasterVolumeScalar(_selectedDeviceId, (float)(e.NewValue / 100.0));

        private void ChkMute_Changed(object sender, RoutedEventArgs e)
            => _deviceService.SetMute(_selectedDeviceId, ChkMute.IsChecked == true);

        private void LstPresets_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            if (LstPresets.SelectedItem is string name && _presets.TryGetValue(name, out var bands))
            {
                for (int i = 0; i < 30; i++) _eqSliders[i].Value = bands[i];
            }
        }

        private void BtnResetFlat_Click(object sender, RoutedEventArgs e)
        {
            for (int i = 0; i < 30; i++) _eqSliders[i].Value = 0;
        }

        private void ChkEqBypass_Changed(object sender, RoutedEventArgs e)
            => _dsp?.SetEqBypass(ChkEqBypass.IsChecked == true);

        private void SldVst_ValueChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
            => _dsp?.SetTubeVst((float)SldTubeDrive.Value, (float)SldTubeMix.Value);

        private void LimiterParam_Changed(object sender, RoutedEventArgs e) => SyncAllParamsToDsp();

        private void UpdateTelemetry()
        {
            if (_dsp == null) return;
            TxtTelemetry.Text = $"Peak L/R: {_dsp.LeftPeakDb:F1} / {_dsp.RightPeakDb:F1} dBFS | GR: {_dsp.GainReductionDb:F1} dB";
        }

        private void CleanupAudio()
        {
            _capture?.StopRecording();
            _capture?.Dispose();
            _capture = null;
            _output?.Stop();
            _output?.Dispose();
            _output = null;
            _audioReader?.Dispose();
            _audioReader = null;
        }
    }
}
