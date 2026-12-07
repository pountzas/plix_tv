import { open } from '@tauri-apps/plugin-shell'

export async function openExternalUrl(url: string): Promise<void> {
  await open(url)
}