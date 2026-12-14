// Lets the website know it runs inside the desktop app (for example to hide "Download the app").
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('bimziDesktop', { platform: process.platform, version: process.versions.electron });
