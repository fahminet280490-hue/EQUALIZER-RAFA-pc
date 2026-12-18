using System;
using System.Collections.Generic;
using System.Linq;
using NAudio.CoreAudioApi;

namespace WinAudioEQ15.Audio
{
    public sealed class WindowsPlaybackDevice
    {
        public string Id { get; init; } = string.Empty;
        public string Name { get; init; } = string.Empty;
        public bool IsDefault { get; init; }
    }

    public sealed class WasapiDeviceService : IDisposable
    {
        private readonly MMDeviceEnumerator _enumerator = new();

        public IReadOnlyList<WindowsPlaybackDevice> GetPlaybackDevices()
        {
            string defaultId = string.Empty;
            try
            {
                using var def = _enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
                defaultId = def.ID;
            }
            catch
            {
                // Ignore if no active default render endpoint
            }

            return _enumerator
                .EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active)
                .Select(d => new WindowsPlaybackDevice
                {
                    Id = d.ID,
                    Name = d.FriendlyName,
                    IsDefault = d.ID == defaultId
                })
                .ToList();
        }

        public MMDevice? GetDeviceById(string? deviceId)
        {
            if (string.IsNullOrWhiteSpace(deviceId))
            {
                return _enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            }
            return _enumerator.GetDevice(deviceId);
        }

        public float GetMasterVolumeScalar(string? deviceId)
        {
            using var dev = GetDeviceById(deviceId);
            return dev?.AudioEndpointVolume.MasterVolumeLevelScalar ?? 0.8f;
        }

        public void SetMasterVolumeScalar(string? deviceId, float scalar)
        {
            using var dev = GetDeviceById(deviceId);
            if (dev is null) return;
            dev.AudioEndpointVolume.MasterVolumeLevelScalar = Math.Clamp(scalar, 0f, 1f);
        }

        public void SetMute(string? deviceId, bool muted)
        {
            using var dev = GetDeviceById(deviceId);
            if (dev is null) return;
            dev.AudioEndpointVolume.Mute = muted;
        }

        public void Dispose() => _enumerator.Dispose();
    }
}
