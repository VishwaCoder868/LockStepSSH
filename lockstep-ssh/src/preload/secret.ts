import { contextBridge, ipcRenderer } from 'electron'
import { SECRET_IPC, type SecretApi } from '@contracts/secrets'

// Used only by the password window.
const api: SecretApi = {
  getDetails: () => ipcRenderer.invoke(SECRET_IPC.details),
  submit: (secret) => ipcRenderer.invoke(SECRET_IPC.submit, secret),
  cancel: () => ipcRenderer.invoke(SECRET_IPC.cancel)
}

contextBridge.exposeInMainWorld('secretPrompt', api)
