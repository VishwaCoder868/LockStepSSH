import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { LockstepApi } from '@contracts/index'
import { CONNECTION } from '@contracts/connection'
import { FILES } from '@contracts/files'
import { PRIVILEGE } from '@contracts/privilege'
import { SERVERS } from '@contracts/servers'
import { TERMINAL } from '@contracts/terminal'
import { USER_TRACKING } from '@contracts/userTracking'
import { WINDOW } from '@contracts/window'

/** Listens to one backend event. Returns a function that stops listening. */
function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

/**
 * Events that belong to one session (tab). Each tab hears only its own events.
 * There is one listener for all tabs, because many tabs can be open.
 */
function sessionEvents<T>(
  channel: string
): (sessionId: string, listener: (value: T) => void) => () => void {
  const listeners = new Map<string, (value: T) => void>()
  ipcRenderer.on(channel, (_event, sessionId: string, value: T) =>
    listeners.get(sessionId)?.(value)
  )
  return (sessionId, listener) => {
    listeners.set(sessionId, listener)
    return () => {
      if (listeners.get(sessionId) === listener) listeners.delete(sessionId)
    }
  }
}

// The complete list of what the UI can do. It is in one file on purpose: easy to check.
// One small function per action. Never expose ipcRenderer itself:
// with it, the UI could send any message to the backend.
const api: LockstepApi = {
  servers: {
    load: () => ipcRenderer.invoke(SERVERS.load),
    saveServer: (id, details) => ipcRenderer.invoke(SERVERS.saveServer, id, details),
    removeServer: (id) => ipcRenderer.invoke(SERVERS.removeServer, id),
    saveFolder: (id, details) => ipcRenderer.invoke(SERVERS.saveFolder, id, details),
    removeFolder: (id) => ipcRenderer.invoke(SERVERS.removeFolder, id),
    chooseKeyFile: () => ipcRenderer.invoke(SERVERS.chooseKeyFile)
  },
  connection: {
    connect: (sessionId, serverId) => ipcRenderer.invoke(CONNECTION.connect, sessionId, serverId),
    disconnect: (sessionId) => ipcRenderer.invoke(CONNECTION.disconnect, sessionId),
    forgetIdentity: (serverId) => ipcRenderer.invoke(CONNECTION.forgetIdentity, serverId),
    onLost: sessionEvents(CONNECTION.lost)
  },
  terminal: {
    start: (sessionId, size) => ipcRenderer.invoke(TERMINAL.start, sessionId, size),
    write: (sessionId, data) => ipcRenderer.invoke(TERMINAL.write, sessionId, data),
    resize: (sessionId, size) => ipcRenderer.invoke(TERMINAL.resize, sessionId, size),
    shown: (sessionId, count) => ipcRenderer.invoke(TERMINAL.shown, sessionId, count),
    copyText: (text) => ipcRenderer.invoke(TERMINAL.copyText, text),
    onData: sessionEvents(TERMINAL.data)
  },
  userTracking: {
    onChange: sessionEvents(USER_TRACKING.changed)
  },
  privilege: {
    unlock: (sessionId) => ipcRenderer.invoke(PRIVILEGE.unlock, sessionId),
    onChange: sessionEvents(PRIVILEGE.changed)
  },
  files: {
    list: (sessionId, path) => ipcRenderer.invoke(FILES.list, sessionId, path),
    read: (sessionId, path) => ipcRenderer.invoke(FILES.read, sessionId, path),
    save: (sessionId, request) => ipcRenderer.invoke(FILES.save, sessionId, request),
    create: (sessionId, path) => ipcRenderer.invoke(FILES.create, sessionId, path),
    remove: (sessionId, path) => ipcRenderer.invoke(FILES.remove, sessionId, path)
  },
  window: {
    minimize: () => ipcRenderer.invoke(WINDOW.minimize),
    toggleMaximize: () => ipcRenderer.invoke(WINDOW.toggleMaximize),
    close: () => ipcRenderer.invoke(WINDOW.close),
    isMaximized: () => ipcRenderer.invoke(WINDOW.isMaximized),
    onMaximizedChange: (listener) => listen(WINDOW.maximizedChanged, listener)
  }
}

contextBridge.exposeInMainWorld('lockstep', api)
