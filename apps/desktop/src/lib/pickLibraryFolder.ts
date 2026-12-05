import { open } from '@tauri-apps/plugin-dialog'

export async function pickLibraryFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Choose a library folder',
  })
  if (selected == null) {
    return null
  }
  return typeof selected === 'string' ? selected : null
}