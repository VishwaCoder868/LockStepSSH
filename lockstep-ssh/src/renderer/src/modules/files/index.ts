import { lazy } from 'react'

/** Monaco is big, so it is loaded only when the first file opens. */
export const Editor = lazy(() => import('./Editor').then((module) => ({ default: module.Editor })))
export { FileBrowser } from './FileBrowser'
export { useOpenFile, type OpenFile } from './useOpenFile'
