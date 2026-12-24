import { ServerPinQr } from './ServerPinQr'
import { formatPinExpiry, splitPairingPin } from './serverDevicesCopy'

type ServerPairingPinSectionProps = {
  pin: string
  expiresAt: string
  effectiveNowMs: number
  lanEnabled: boolean
  lanAddress: string | null
  showPinDisabled: boolean
  showPinPending: boolean
  showPinError: boolean
  hasPin: boolean
  onShowPin: () => void
}

export function ServerPairingPinSection({
  pin,
  expiresAt,
  effectiveNowMs,
  lanEnabled,
  lanAddress,
  showPinDisabled,
  showPinPending,
  showPinError,
  hasPin,
  onShowPin,
}: ServerPairingPinSectionProps) {
  const pinDigits = splitPairingPin(pin)
  const pinExpiry = formatPinExpiry(expiresAt, effectiveNowMs)
  const showQr =
    hasPin && lanEnabled && lanAddress !== null && lanAddress !== ''

  return (
    <div className="server-devices-pin">
      {pinDigits.length > 0 ? (
        <div className="server-devices-pin-digits" aria-label="Pairing PIN">
          {pinDigits.map((digit, index) => (
            <span key={`${digit}-${index}`} className="server-devices-pin-digit">
              {digit}
            </span>
          ))}
        </div>
      ) : (
        <p className="placeholder-copy">Generate a PIN to pair a device.</p>
      )}
      {hasPin ? <p className="server-devices-pin-expiry">{pinExpiry}</p> : null}
      {showQr ? <ServerPinQr lanBaseUrl={lanAddress} pin={pin} /> : null}
      <button
        type="button"
        className="server-devices-pin-new"
        disabled={showPinDisabled || showPinPending}
        onClick={onShowPin}
      >
        {hasPin ? 'New PIN' : 'Show PIN'}
      </button>
      {showPinError ? <p role="alert">Failed to start pairing</p> : null}
    </div>
  )
}