import { assertHttpsOfficialUrl } from '../api/officialPagePlayback'

export type OpenOfficialGreekTitleResult =
  | { ok: true }
  | { ok: false; url: string; message: string }

export async function openOfficialGreekTitle(input: {
  mediaId: string
  officialPageUrl: string
  recordOpened: (mediaId: string) => Promise<void>
  openUrl: (url: string) => Promise<void>
}): Promise<OpenOfficialGreekTitleResult> {
  let url: string
  try {
    url = assertHttpsOfficialUrl(input.officialPageUrl)
  } catch {
    return {
      ok: false,
      url: input.officialPageUrl,
      message: 'This link is not a secure https page',
    }
  }

  await input.recordOpened(input.mediaId)
  try {
    await input.openUrl(url)
    return { ok: true }
  } catch {
    return {
      ok: false,
      url,
      message: 'Could not open this page in your browser',
    }
  }
}