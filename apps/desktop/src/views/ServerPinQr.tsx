import { buildServerPinQrPayload, encodeQrPairingPayload } from '@plix/api'
import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'

export type ServerPinQrProps = {
  lanBaseUrl: string
  pin: string
}

export function ServerPinQr({ lanBaseUrl, pin }: ServerPinQrProps) {
  const payload = useMemo(
    () => encodeQrPairingPayload(buildServerPinQrPayload({ baseUrl: lanBaseUrl, pin })),
    [lanBaseUrl, pin],
  )
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    void QRCode.toString(payload, { type: 'svg', margin: 1, width: 220 }).then((value) => {
      if (!cancelled) {
        setSvg(value)
      }
    })
    return () => {
      cancelled = true
    }
  }, [payload])
  return (
    <div className="server-pin-qr" data-testid="server-pin-qr" aria-label="Server pairing QR">
      {svg !== null ? (
        <span
          // eslint-disable-next-line react/no-danger -- SVG from trusted local encoder
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : null}
      <span className="server-pin-qr-url">{lanBaseUrl}</span>
    </div>
  )
}