import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('readyLink', {
  getSnapshot: () => ipcRenderer.invoke('readylink:get-snapshot'),
  setAutoAccept: (enabled: boolean) => ipcRenderer.invoke('readylink:set-auto', enabled),
  chooseLeaguePath: () => ipcRenderer.invoke('readylink:choose-league-path'),
  rotateKey: () => ipcRenderer.invoke('readylink:rotate-key'),
  copy: (text: string) => ipcRenderer.invoke('readylink:copy', text),
  getStartup: () => ipcRenderer.invoke('readylink:get-startup'),
  setStartup: (enabled: boolean) => ipcRenderer.invoke('readylink:set-startup', enabled),
  onSnapshot: (callback: (snapshot: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: unknown) => callback(snapshot);
    ipcRenderer.on('readylink:snapshot', listener);
    return () => ipcRenderer.off('readylink:snapshot', listener);
  }
});
