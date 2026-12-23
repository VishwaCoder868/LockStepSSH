import type { FileEntry } from '@contracts/files'
import archive from '@/assets/icons/package-x-generic.svg'
import folder from '@/assets/icons/folder.svg'
import image from '@/assets/icons/image-x-generic.svg'
import other from '@/assets/icons/application-x-generic.svg'
import script from '@/assets/icons/text-x-script.svg'
import text from '@/assets/icons/text-x-generic.svg'

export const join = (parent: string, name: string): string =>
  parent === '/' ? `/${name}` : `${parent}/${name}`

export const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/')) || '/'

export const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** GNOME counts in steps of 1000, not 1024. */
export function sizeText(bytes: number): string {
  if (bytes < 1000) return bytes === 1 ? '1 byte' : `${bytes} bytes`
  const units = ['kB', 'MB', 'GB', 'TB']
  let value = bytes / 1000
  let unit = 0
  while (value >= 999.95 && unit < units.length - 1) {
    value /= 1000
    unit++
  }
  return `${value.toFixed(1)} ${units[unit]}`
}

/** Today: the time. This year: day and month. Older: with the year. */
export function dateText(seconds: number, now = new Date()): string {
  const date = new Date(seconds * 1000)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  }
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric'
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year })
}

export function iconFor({ kind, name }: FileEntry): string {
  if (kind === 'folder') return folder
  if (kind === 'other') return other
  if (/\.(sh|bash|zsh|py|js|mjs|ts|rb|pl|php|lua)$/i.test(name)) return script
  if (/\.(zip|tar|gz|tgz|bz2|xz|zst|7z|rar|deb|rpm)$/i.test(name)) return archive
  if (/\.(png|jpe?g|gif|webp|svg|ico|bmp)$/i.test(name)) return image
  return text
}
