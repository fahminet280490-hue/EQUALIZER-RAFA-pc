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
        private readonly Slider[] _eqSliders = new Slider[15];
        private readonly DispatcherTimer _meterTimer = new() { Interval = TimeSpan.FromMilliseconds(40) };

        private IWavePlayer? _output;
        private WaveStream? _audioReader;
        private Eq15DspProvider? _dsp;
        private string? _selectedDeviceId;

        private readonly Dictionary<string, float[]> _presets = new()
        {
            ["Flat (Referensi)"] = new float[] { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
            ["Bass Boost & Sub Punch"] = new float[] { 4.5f, 6f, 5.5f, 4f, 2f, 0.5f, -0.5f, -0.5f, 0, 0.5f, 1.5f, 2f, 2.5f, 2f, 1f },
            ["Vokal & Podcast Jernih"] = new float[] { -6f, -4.5f, -3f, -1.5f, 0, 0.5f, -1f, 0.5f, 2f, 3.5f, 4.5f, 4f, 2.5f, 1f, -1f },
            ["Studio Warmth"] = new float[] { 1.5f, 2f, 2f, 1.5f, 1f, 0.5f, -0.5f, -1f, 0, 0.5f, 1.5f, 2.5f, 3f, 3.5f, 2.5f },
            ["Gaming FPS"] = new float[] { -4f, -3.5f, -2.5f, -1.5f, -0.5f, 0, 0.5f, 1.5f, 2.5f, 3.5f, 5f, 6f, 4.5f, 2f, 0.5f },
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
            string[] labels = { "25", "40", "63", "100", "160", "250", "400", "630", "1k", "1.6k", "2.5k", "4k", "6.3k", "10k", "16k" };
            for (int i = 0; i < 15; i++)
            {
                int idx = i;
                var panel = new DockPanel { Margin = new Thickness(2) };
                var lbl = new TextBlock
                {
                    Text = labels[i],
                    FontSize = 10,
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
            _output = new WasapiOut(device, AudioClientShareMode.Shared, false, 40);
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

            // Capture live Windows loopback audio and route through EQ-15 + Limiter
            var capture = new WasapiLoopbackCapture();
            var buffered = new BufferedWaveProvider(capture.WaveFormat) { DiscardOnBufferOverflow = true };
            capture.DataAvailable += (_, args) => buffered.AddSamples(args.Buffer, 0, args.BytesRecorded);
            capture.StartRecording();

            _dsp = new Eq15DspProvider(buffered.ToSampleProvider());
            SyncAllParamsToDsp();
            var device = _deviceService.GetDeviceById(_selectedDeviceId);
            _output = new WasapiOut(device, AudioClientShareMode.Shared, false, 40);
            _output.Init(_dsp);
            _output.Play();
            BtnEngineToggle.Content = "Hentikan Audio";
        }

        private void SyncAllParamsToDsp()
        {
            if (_dsp == null) return;
            for (int i = 0; i < 15; i++) _dsp.SetBandGain(i, (float)_eqSliders[i].Value);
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
                for (int i = 0; i < 15; i++) _eqSliders[i].Value = bands[i];
            }
        }

        private void BtnResetFlat_Click(object sender, RoutedEventArgs e)
        {
            for (int i = 0; i < 15; i++) _eqSliders[i].Value = 0;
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
            _output?.Stop();
            _output?.Dispose();
            _output = null;
            _audioReader?.Dispose();
            _audioReader = null;
        }
    }
}
