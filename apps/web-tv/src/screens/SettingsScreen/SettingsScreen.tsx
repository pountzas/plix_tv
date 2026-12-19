import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { FocusableTile } from '../../components/FocusableTile'
import { findNextFocus, type FocusRect } from '../../focus/spatial'
import { mapKeyCode, type RemotePlatform } from '../../keys/remoteKeys'
import { plixColors, plixSafeArea, plixSpacing } from '../../theme/tokens'
import type { SettingsContent } from './buildSettingsContent'
import {
  SETTINGS_CATEGORIES,
  settingsCategoryLabel,
  type SettingsCategory,
} from './settingsCategory'
import {
  focusIdForCategory,
  parseCategoryFocusId,
  resolveSettingsFocusedId,
  settingsActionFocusIds,
  SETTINGS_FOCUS_FORGET,
  SETTINGS_FOCUS_UNPAIR,
} from './settingsFocus'

export type SettingsScreenProps = {
  content: SettingsContent
  playbackSummary: string
  category: SettingsCategory
  onCategoryChange: (category: SettingsCategory) => void
  unpairBusy: boolean
  unpairServerError: boolean
  unpairMessage: string | null
  onBack: () => void
  onUnpair: () => void
  onForgetOnThisTv: () => void
}

const shellStyle: CSSProperties = {
  width: 1920,
  height: 1080,
  boxSizing: 'border-box',
  padding: `${plixSafeArea.vertical}px ${plixSafeArea.horizontal}px`,
  backgroundColor: plixColors.background,
  color: plixColors.textPrimary,
  fontFamily: 'system-ui, sans-serif',
  overflow: 'hidden',
  display: 'flex',
}

const navStyle: CSSProperties = {
  width: 220,
  display: 'flex',
  flexDirection: 'column',
  marginRight: plixSpacing.xl,
  flexShrink: 0,
}

const mainStyle: CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
}

const rowStyle: CSSProperties = {
  display: 'flex',
  fontSize: 22,
  lineHeight: 1.4,
  marginBottom: plixSpacing.md,
}

const labelStyle: CSSProperties = {
  width: 140,
  color: plixColors.textSecondary,
  flexShrink: 0,
  marginRight: plixSpacing.lg,
}

const dangerCopyStyle: CSSProperties = {
  color: plixColors.danger,
  fontSize: 20,
  maxWidth: 720,
  lineHeight: 1.5,
  marginBottom: plixSpacing.md,
  marginTop: 0,
}

const sectionTextStyle: CSSProperties = {
  fontSize: 22,
  lineHeight: 1.5,
  marginTop: 0,
  marginBottom: plixSpacing.md,
}

function remoteKeyPlatform(): RemotePlatform {
  return typeof window !== 'undefined' && window.tizen ? 'tizen' : 'browser'
}

function SettingsRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={rowStyle}>
      <span style={labelStyle}>{label}</span>
      <span data-testid={`settings-row-${label.toLowerCase()}`}>{value}</span>
    </div>
  )
}

export function SettingsScreen({
  content,
  playbackSummary,
  category,
  onCategoryChange,
  unpairBusy,
  unpairServerError,
  unpairMessage,
  onBack,
  onUnpair,
  onForgetOnThisTv,
}: SettingsScreenProps) {
  const actionIds = useMemo(
    () => settingsActionFocusIds({ category, unpairServerError }),
    [category, unpairServerError],
  )

  const focusNodes = useMemo((): FocusRect[] => {
    const categories = SETTINGS_CATEGORIES.map((item, index) => ({
      id: focusIdForCategory(item),
      x: 0,
      y: index * 72,
      width: 220,
      height: 64,
    }))
    const actions = actionIds.map((id, index) => ({
      id,
      x: 280,
      y: 320 + index * 88,
      width: 280,
      height: 72,
    }))
    return [...categories, ...actions]
  }, [actionIds])

  const [focusedId, setFocusedId] = useState(() => focusIdForCategory(category))

  const activeFocusId = useMemo(
    () => resolveSettingsFocusedId(focusNodes, focusedId, category),
    [focusNodes, focusedId, category],
  )

  useEffect(() => {
    setFocusedId((current) => resolveSettingsFocusedId(focusNodes, current, category))
  }, [focusNodes, category])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes use keyCode
      const mapped = mapKeyCode(remoteKeyPlatform(), event.keyCode)
      if (!mapped) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'back') {
        onBack()
        return
      }
      if (mapped.action === 'enter') {
        const cat = parseCategoryFocusId(activeFocusId)
        if (cat != null) {
          onCategoryChange(cat)
          setFocusedId(focusIdForCategory(cat))
          return
        }
        if (activeFocusId === SETTINGS_FOCUS_UNPAIR && !unpairBusy) {
          onUnpair()
          return
        }
        if (activeFocusId === SETTINGS_FOCUS_FORGET && !unpairBusy) {
          onForgetOnThisTv()
        }
        return
      }
      if (
        mapped.action === 'left' ||
        mapped.action === 'right' ||
        mapped.action === 'up' ||
        mapped.action === 'down'
      ) {
        const next = findNextFocus(focusNodes, activeFocusId, mapped.action)
        if (next) {
          setFocusedId(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [
    activeFocusId,
    focusNodes,
    onBack,
    onCategoryChange,
    onForgetOnThisTv,
    onUnpair,
    unpairBusy,
  ])

  return (
    <main style={shellStyle} data-testid="settings-screen">
      <nav style={navStyle} aria-label="Settings categories">
        <h1 style={{ marginTop: 0, marginBottom: plixSpacing.md, fontSize: 32 }}>
          Settings
        </h1>
        {SETTINGS_CATEGORIES.map((item) => (
          <FocusableTile
            key={item}
            id={focusIdForCategory(item)}
            label={settingsCategoryLabel(item)}
            focused={activeFocusId === focusIdForCategory(item)}
            onActivate={() => {
              onCategoryChange(item)
              setFocusedId(focusIdForCategory(item))
            }}
          />
        ))}
      </nav>
      <section style={mainStyle} aria-label={settingsCategoryLabel(category)}>
        {category === 'server' ? (
          <>
            <SettingsRow label="Server" value={content.serverHeadline} />
            <SettingsRow label="Address" value={content.serverAddress} />
            <SettingsRow
              label="This TV"
              value={`${content.thisTvName} · ${content.thisTvKind}`}
            />
            <SettingsRow label="Token" value={content.tokenStatus} />
            <p style={dangerCopyStyle}>
              Unpair this TV: Removes this TV from {content.serverName} and deletes its
              saved token
            </p>
            <div data-testid="settings-unpair">
              <FocusableTile
                id={SETTINGS_FOCUS_UNPAIR}
                label={unpairBusy ? 'Unpairing…' : 'Unpair this TV'}
                focused={activeFocusId === SETTINGS_FOCUS_UNPAIR}
                onActivate={() => {
                  if (!unpairBusy) {
                    onUnpair()
                  }
                }}
              />
            </div>
            {unpairServerError ? (
              <>
                <p
                  style={{
                    color: plixColors.danger,
                    fontSize: 20,
                    marginBottom: plixSpacing.md,
                  }}
                >
                  {unpairMessage ?? 'Could not reach the server.'}
                </p>
                <FocusableTile
                  id={SETTINGS_FOCUS_FORGET}
                  label="Forget on this TV"
                  focused={activeFocusId === SETTINGS_FOCUS_FORGET}
                  onActivate={() => {
                    if (!unpairBusy) {
                      onForgetOnThisTv()
                    }
                  }}
                />
              </>
            ) : null}
          </>
        ) : null}
        {category === 'playback' ? (
          <SettingsRow label="This TV" value={playbackSummary} />
        ) : null}
        {category === 'devices' ? (
          <p style={sectionTextStyle}>
            Paired phones can send video here with Play on TV.
          </p>
        ) : null}
        {category === 'about' ? (
          <>
            <SettingsRow
              label="Version"
              value={`${content.appVersion} · API ${content.apiVersion}`}
            />
            <SettingsRow label="Quality" value="Original" />
          </>
        ) : null}
      </section>
    </main>
  )
}