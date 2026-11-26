const { contextBridge, ipcRenderer } = require('electron')

function sync(channel, ...args) {
  try {
    return ipcRenderer.sendSync(channel, ...args)
  } catch {
    return null
  }
}

function call(channel, ...args) {
  return ipcRenderer.invoke(channel, ...args)
}

contextBridge.exposeInMainWorld('workbenchStore', {
  hydrate: sync('wb-store:hydrate') || {},
  write: (key, value) => call('wb-store:write', key, value),
  logs: () => sync('wb-store:logs') || [],
  appendLog: (log) => call('wb-store:logs:append', log),
  updateLog: (id, patch) => call('wb-store:logs:update', id, patch),
  clearLogs: () => call('wb-store:logs:clear'),
  openDir: () => call('wb-store:open-dir'),
})
