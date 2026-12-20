import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PIN_LENGTH } from '../../pairing/pinEntryState'
import { findNextFocus } from '../../focus/spatial'
import { mapKeyCode, type RemotePlatform } from '../../keys/remoteKeys'
import { FocusableTile } from '../../components/FocusableTile'
import { focusedBoxShadow, plixColors, plixFocus, plixRadius, plixSpacing } from '../../theme/tokens'
import { PinPad } from './PinPad'
import { PairQrSvg } from './PairQrSvg'
import { PAIR_SCREEN_COPY } from './pairScreenCopy'
import { isPinPadFocusId, pairFocusNodes, type PairFocusId } from './pairScreenFocus'

const columnStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100%',
}

const fieldBlockStyle: CSSProperties = {
  width: 520,
  marginBottom: plixSpacing.lg,
}

const inputStyle: CSSProperties = {
  boxSizing: 'border-box',
  width: '100%',
  padding: `${plixSpacing.md}px ${plixSpacing.lg}px`,
  marginTop: plixSpacing.sm,
  backgroundColor: plixColors.surfaceRaised,
  color: plixColors.textPrimary,
  border: `2px solid ${plixColors.border}`,
  borderRadius: plixRadius.md,
  fontSize: 28,
  outline: 'none',
}

const labelStyle: CSSProperties = {
  color: plixColors.textSecondary,
  fontSize: 18,
  margin: 0,
}

const titleStyle: CSSProperties = {
  marginTop: 0,
  marginBottom: plixSpacing.sm,
  fontSize: 48,
}

const subtitleStyle: CSSProperties = {
  color: plixColors.textSecondary,
  fontSize: 22,
  marginTop: 0,
  marginBottom: plixSpacing.xl,
  textAlign: 'center',
  maxWidth: 720,
}

const serverCardStyle: CSSProperties = {
  width: 520,
  padding: plixSpacing.lg,
  marginBottom: plixSpacing.lg,
  backgroundColor: plixColors.surface,
  border: `1px solid ${plixColors.border}`,
  borderRadius: plixRadius.lg,
}

const pinBoxRowStyle: CSSProperties = {
  marginBottom: plixSpacing.lg,
}

const pinCellStyle = (filled: boolean): CSSProperties => ({
  display: 'inline-block',
  width: 56,
  height: 64,
  marginRight: plixSpacing.sm,
  lineHeight: '64px',
  textAlign: 'center',
  fontSize: 32,
  backgroundColor: plixColors.surfaceRaised,
  border: `1px solid ${plixColors.border}`,
  borderRadius: plixRadius.md,
  color: filled ? plixColors.textPrimary : plixColors.textMuted,
})

const errorStyle: CSSProperties = {
  color: plixColors.danger,
  fontSize: 20,
  marginTop: plixSpacing.md,
  maxWidth: 720,
  textAlign: 'center',
}

const footnoteStyle: CSSProperties = {
  color: plixColors.textMuted,
  fontSize: 18,
  marginTop: plixSpacing.lg,
}

function focusedInputStyle(focused: boolean): CSSProperties {
  if (!focused) {
    return inputStyle
  }
  return {
    ...inputStyle,
    borderColor: plixFocus.ringColor,
    boxShadow: focusedBoxShadow(),
  }
}

type PairScreenProps = {
  screenMode?: 'qr' | 'manual'
  qrPayload?: string | null
  onEnterPinMode?: () => void
  serverAddressInput: string
  onServerAddressInputChange: (value: string) => void
  deviceNameInput: string
  onDeviceNameInputChange: (value: string) => void
  pinDigits: string
  onPinDigit: (digit: string) => void
  onPinBackspace: () => void
  onPair: () => void
  onUseGeneratedName: () => void
  canSubmit: boolean
  busy: boolean
  error: string | null
  serverCardTitle: string
  resolvedServerUrl: string | null
  remotePlatform: RemotePlatform
  onBack: () => void
}

export function PairScreen({
  screenMode = 'manual',
  qrPayload = null,
  onEnterPinMode,
  serverAddressInput,
  onServerAddressInputChange,
  deviceNameInput,
  onDeviceNameInputChange,
  pinDigits,
  onPinDigit,
  onPinBackspace,
  onPair,
  onUseGeneratedName,
  canSubmit,
  busy,
  error,
  serverCardTitle,
  resolvedServerUrl,
  remotePlatform,
  onBack,
}: PairScreenProps) {
  const [focusedId, setFocusedId] = useState<PairFocusId>('server-address')
  const serverInputRef = useRef<HTMLInputElement>(null)
  const deviceNameInputRef = useRef<HTMLInputElement>(null)
  const focusNodes = useMemo(() => pairFocusNodes(), [])

  useEffect(() => {
    if (screenMode === 'qr' && qrPayload !== null) {
      setFocusedId('enter-pin-mode')
    }
  }, [qrPayload, screenMode])

  useEffect(() => {
    if (screenMode === 'qr' && qrPayload !== null) {
      const onKeyDown = (event: KeyboardEvent) => {
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes expose keyCode
        const mapped = mapKeyCode(remotePlatform, event.keyCode)
        if (!mapped) {
          return
        }
        event.preventDefault()
        if (mapped.action === 'back') {
          onBack()
          return
        }
        if (mapped.action === 'enter' && focusedId === 'enter-pin-mode') {
          onEnterPinMode?.()
        }
      }
      window.addEventListener('keydown', onKeyDown)
      return () => {
        window.removeEventListener('keydown', onKeyDown)
      }
    }
    return undefined
  }, [focusedId, onBack, onEnterPinMode, qrPayload, remotePlatform, screenMode])

  useEffect(() => {
    if (screenMode === 'qr') {
      return undefined
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes expose keyCode
      const mapped = mapKeyCode(remotePlatform, event.keyCode)
      if (!mapped) {
        return
      }
      const inTextInput = event.target instanceof HTMLInputElement
      if (
        inTextInput &&
        (mapped.action === 'digit' ||
          mapped.action === 'back' ||
          mapped.action === 'left' ||
          mapped.action === 'right')
      ) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'back') {
        onBack()
        return
      }
      if (mapped.action === 'digit') {
        onPinDigit(String(mapped.digit))
        return
      }
      if (mapped.action === 'enter') {
        if (focusedId === 'server-address') {
          serverInputRef.current?.focus()
          return
        }
        if (focusedId === 'device-name') {
          deviceNameInputRef.current?.focus()
          return
        }
        if (focusedId === 'pair-submit' && canSubmit && !busy) {
          onPair()
          return
        }
        if (focusedId === 'generated-name' && !busy) {
          onUseGeneratedName()
          return
        }
        if (isPinPadFocusId(focusedId)) {
          if (focusedId === 'pin-backspace') {
            onPinBackspace()
          } else {
            onPinDigit(focusedId.replace('pin-', ''))
          }
        }
        return
      }
      if (
        mapped.action === 'left' ||
        mapped.action === 'right' ||
        mapped.action === 'up' ||
        mapped.action === 'down'
      ) {
        const next = findNextFocus(focusNodes, focusedId, mapped.action)
        if (next) {
          setFocusedId(next as PairFocusId)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [
    busy,
    canSubmit,
    focusNodes,
    focusedId,
    onBack,
    onPinBackspace,
    onPinDigit,
    onPair,
    onUseGeneratedName,
    remotePlatform,
    screenMode,
  ])

  const pinSlots = Array.from({ length: PIN_LENGTH }, (_, index) => pinDigits[index] ?? '')

  if (screenMode === 'qr' && qrPayload !== null) {
    return (
      <div style={columnStyle} data-testid="pair-screen" data-pair-mode="qr">
        <h1 style={titleStyle}>{PAIR_SCREEN_COPY.qrTitle}</h1>
        <p style={subtitleStyle}>{PAIR_SCREEN_COPY.qrInstructions}</p>
        <PairQrSvg payload={qrPayload} />
        <p style={footnoteStyle}>
          {busy ? PAIR_SCREEN_COPY.qrWaiting : PAIR_SCREEN_COPY.qrExpiry}
        </p>
        <FocusableTile
          id="enter-pin-mode"
          label={PAIR_SCREEN_COPY.enterPinButton}
          focused={focusedId === 'enter-pin-mode'}
          onActivate={() => {
            onEnterPinMode?.()
          }}
        />
        {error !== null ? (
          <p style={errorStyle} role="alert" data-testid="pair-error">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div style={columnStyle} data-testid="pair-screen" data-pair-mode="manual">
      <h1 style={titleStyle}>{PAIR_SCREEN_COPY.title}</h1>
      <p style={subtitleStyle}>{PAIR_SCREEN_COPY.instructions}</p>

      <div style={serverCardStyle} data-testid="pair-server-card">
        <p style={{ ...labelStyle, marginBottom: plixSpacing.xs }}>Server</p>
        <p style={{ fontSize: 28, margin: 0 }}>{serverCardTitle}</p>
        <p style={{ color: plixColors.textSecondary, fontSize: 20, marginTop: plixSpacing.sm }}>
          {resolvedServerUrl ?? 'Enter a server address below'}
        </p>
        <p style={{ color: plixColors.textMuted, fontSize: 16, marginTop: plixSpacing.sm }}>
          Using a manually entered address
        </p>
      </div>

      <div style={fieldBlockStyle}>
        <label htmlFor="pair-server-address-input" style={labelStyle}>
          {PAIR_SCREEN_COPY.serverLabel}
        </label>
        <input
          ref={serverInputRef}
          id="pair-server-address-input"
          data-testid="pair-server-address-input"
          type="text"
          value={serverAddressInput}
          onChange={(event) => {
            onServerAddressInputChange(event.target.value)
          }}
          onFocus={() => {
            setFocusedId('server-address')
          }}
          style={focusedInputStyle(focusedId === 'server-address')}
          autoComplete="off"
          spellCheck={false}
        />
        <p style={{ color: plixColors.textMuted, fontSize: 16, marginTop: plixSpacing.xs }}>
          {PAIR_SCREEN_COPY.serverHint}
        </p>
      </div>

      <div style={fieldBlockStyle}>
        <label htmlFor="pair-device-name-input" style={labelStyle}>
          {PAIR_SCREEN_COPY.deviceNameLabel}
        </label>
        <input
          ref={deviceNameInputRef}
          id="pair-device-name-input"
          data-testid="pair-device-name-input"
          type="text"
          value={deviceNameInput}
          onChange={(event) => {
            onDeviceNameInputChange(event.target.value)
          }}
          onFocus={() => {
            setFocusedId('device-name')
          }}
          style={focusedInputStyle(focusedId === 'device-name')}
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div style={pinBoxRowStyle} data-testid="pair-pin-slots" aria-label="PIN entry">
        {pinSlots.map((digit, index) => (
          <span
            key={`pin-slot-${index}`}
            style={pinCellStyle(digit.length > 0)}
            aria-hidden
          >
            {digit}
          </span>
        ))}
      </div>

      <PinPad
        focusedId={isPinPadFocusId(focusedId) ? focusedId : null}
        onDigit={onPinDigit}
        onBackspace={onPinBackspace}
      />

      <div style={{ marginTop: plixSpacing.lg, marginBottom: plixSpacing.sm }}>
        <span style={{ marginRight: plixSpacing.md }}>
          <FocusableTile
            id="pair-submit"
            label={busy ? PAIR_SCREEN_COPY.pairingButton : PAIR_SCREEN_COPY.pairButton}
            focused={focusedId === 'pair-submit'}
            onActivate={() => {
              if (canSubmit && !busy) {
                onPair()
              }
            }}
          />
        </span>
        <FocusableTile
          id="generated-name"
          label={PAIR_SCREEN_COPY.generatedNameButton}
          focused={focusedId === 'generated-name'}
          onActivate={() => {
            if (!busy) {
              onUseGeneratedName()
            }
          }}
        />
      </div>

      <p style={footnoteStyle}>{PAIR_SCREEN_COPY.footnote}</p>

      {error !== null ? (
        <p style={errorStyle} role="alert" data-testid="pair-error">
          {error}
        </p>
      ) : null}

    </div>
  )
}