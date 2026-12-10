import { open } from '@tauri-apps/plugin-shell'

export async function openExternalUrl(url: string): Promise<void> {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:') {
    throw new Error('Only https links can be opened')
  }
  await open(parsed.toString())
}