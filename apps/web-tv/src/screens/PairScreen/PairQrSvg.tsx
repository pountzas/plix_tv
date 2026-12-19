import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

type PairQrSvgProps = {
  payload: string
}

export function PairQrSvg({ payload }: PairQrSvgProps) {
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    void QRCode.toString(payload, { type: 'svg', margin: 2, width: 480 }).then(
      (value) => {
        if (!cancelled) {
          setSvg(value)
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [payload])
  if (svg === null) {
    return <div data-testid="pair-qr-loading" aria-hidden />
  }
  return (
    <div
      data-testid="pair-qr-code"
      aria-label="Pairing QR code"
      // eslint-disable-next-line react/no-danger -- SVG from trusted local encoder
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}