import type { ContinueWatchingItemDto } from '../api/types'
import { ContinuePoster } from './libraryPosters'
import { resumeErrorMessage } from './libraryResumeCopy'
import { continueWatchingLabel } from './movieBrowse'

type LibraryContinueRowProps = {
  items: ContinueWatchingItemDto[]
  baseUrl: string
  movieYearById: ReadonlyMap<string, number | null>
  resumePending: boolean
  resumeAlertTitle: string | null
  onResume: (item: ContinueWatchingItemDto) => void
}

export function LibraryContinueRow({
  items,
  baseUrl,
  movieYearById,
  resumePending,
  resumeAlertTitle,
  onResume,
}: LibraryContinueRowProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <section className="library-continue" aria-label="Continue watching">
      <h2>Continue watching</h2>
      {resumeAlertTitle != null ? (
        <p role="alert">{resumeErrorMessage(resumeAlertTitle)}</p>
      ) : null}
      <ul className="library-continue__list">
        {items.map((item) => (
          <li key={`${item.mediaKind}-${item.mediaId}`}>
            <button
              type="button"
              className="shows-grid__card library-continue__card"
              disabled={resumePending}
              aria-label={`Resume ${item.mediaKind === 'episode' ? item.showTitle ?? item.title : item.title}`}
              onClick={() => { onResume(item); }}
            >
              <ContinuePoster item={item} baseUrl={baseUrl} />
              <span className="library-continue__label">
                {continueWatchingLabel(item, movieYearById)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}