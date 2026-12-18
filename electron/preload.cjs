const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('winAudioDesktop', {
  platform: process.platform,
  isDesktopExe: true,
});
