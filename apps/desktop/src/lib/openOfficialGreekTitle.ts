import { assertHttpsOfficialUrl } from '../api/officialPagePlayback'

export type OpenOfficialGreekTitleResult =
  | { ok: true }
  | { ok: false; url: string; message: string }

const OPEN_FAILED_MESSAGE = 'Could not open this page in your browser'
const PROGRESS_FAILED_MESSAGE = 'Could not save your progress'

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

  try {
    await input.openUrl(url)
  } catch {
    return {
      ok: false,
      url,
      message: OPEN_FAILED_MESSAGE,
    }
  }

  try {
    await input.recordOpened(input.mediaId)
  } catch {
    return {
      ok: false,
      url,
      message: PROGRESS_FAILED_MESSAGE,
    }
  }

  return { ok: true }
}