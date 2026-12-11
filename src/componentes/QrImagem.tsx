import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export function useQr(texto: string, tamanho = 240) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!texto) return setSrc('')
    QRCode.toDataURL(texto, { margin: 1, width: tamanho, errorCorrectionLevel: 'M' }).then(setSrc)
  }, [texto, tamanho])
  return src
}

export function QrImagem({ texto, tamanho = 240, className }: { texto: string; tamanho?: number; className?: string }) {
  const src = useQr(texto, tamanho)
  return src ? <img src={src} alt="QR Code" className={className} width={tamanho} height={tamanho} /> : null
}
