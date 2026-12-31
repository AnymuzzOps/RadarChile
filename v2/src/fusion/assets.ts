import type { Edition } from '../shared/edition'
declare global {
  interface Window {
    radarArchive?: { edition: Edition; assets: Record<string, string> }
  }
}
const offline = window.radarArchive
export const asset = (path: string) => offline?.assets[path] || path
export const download = offline
  ? URL.createObjectURL(new Blob([JSON.stringify(offline.edition, null, 2)], { type: 'application/json' }))
  : '/api/edition'
export async function readEdition(): Promise<Edition> {
  if (offline) return offline.edition
  const response = await fetch('/api/edition')
  if (!response.ok) throw Error('Error de lectura')
  return (await response.json()) as Edition
}

