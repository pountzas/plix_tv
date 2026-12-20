import type { MediaVersionDto } from '../api/types'
import {
  formatVersionAccessibleName,
  formatVersionsSectionTitle,
  formatVersionOptionSubtitle,
  formatVersionOptionTitle,
  shouldShowMovieVersionsPicker,
} from './movieVersions'

export type MovieVersionsSectionProps = {
  versions: MediaVersionDto[]
  selectedId: string
  defaultId: string | null
  onSelect: (versionId: string) => void
}

export function MovieVersionsSection({
  versions,
  selectedId,
  defaultId,
  onSelect,
}: MovieVersionsSectionProps) {
  if (!shouldShowMovieVersionsPicker(versions)) {
    return null
  }

  const heading = formatVersionsSectionTitle(versions.length)

  return (
    <section
      className="movie-detail__card movie-detail__versions"
      aria-labelledby="movie-versions-heading"
    >
      <h2 id="movie-versions-heading" className="movie-detail__versions-heading">
        {heading}
      </h2>
      <fieldset className="movie-detail__versions-list">
        <legend className="movie-detail__versions-legend">Choose a version</legend>
        {versions.map((version) => {
          const isDefault = defaultId != null && version.id === defaultId
          const isSelected = version.id === selectedId
          const optionTitle = formatVersionOptionTitle(version)
          const accessibleName = formatVersionAccessibleName(version, isDefault)
          return (
            <label
              key={version.id}
              className={
                isSelected
                  ? 'movie-detail__version-option movie-detail__version-option--selected'
                  : 'movie-detail__version-option'
              }
            >
              <span className="movie-detail__version-accessible">
                {accessibleName}
              </span>
              <span className="movie-detail__version-copy" aria-hidden="true">
                <span className="movie-detail__version-title">
                  {optionTitle}
                  {isDefault ? (
                    <span className="movie-detail__version-default">Default</span>
                  ) : null}
                </span>
                <span className="movie-detail__version-subtitle">
                  {formatVersionOptionSubtitle(version)}
                </span>
              </span>
              <input
                type="radio"
                name="movie-version"
                className="movie-detail__version-radio"
                checked={isSelected}
                onChange={() => {
                  onSelect(version.id)
                }}
              />
            </label>
          )
        })}
      </fieldset>
      <p className="movie-detail__versions-footnote">
        Default: the highest resolution this PC can direct-play. Progress is shared
        across versions.
      </p>
    </section>
  )
}