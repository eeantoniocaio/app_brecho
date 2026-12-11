import QrScanner from 'qr-scanner'
import { useEffect, useRef, useState } from 'react'

interface Props {
  /** Chamado uma vez por etiqueta. A mesma etiqueta parada na frente da câmera não conta de novo. */
  aoLer: (texto: string) => void
  ativo: boolean
}

// Tempo que um código precisa sumir da câmera para poder ser lido de novo.
const INTERVALO_MS = 1500

export function Leitor({ aoLer, ativo }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const aoLerRef = useRef(aoLer)
  const [erro, setErro] = useState<string | null>(null)
  aoLerRef.current = aoLer

  useEffect(() => {
    if (!ativo || !video.current) return
    const vistoEm = new Map<string, number>()
    const leitor = new QrScanner(
      video.current,
      (r) => {
        const agora = Date.now()
        const ultimo = vistoEm.get(r.data) ?? 0
        vistoEm.set(r.data, agora)
        if (agora - ultimo > INTERVALO_MS) aoLerRef.current(r.data)
      },
      { preferredCamera: 'environment', highlightScanRegion: true, maxScansPerSecond: 8, returnDetailedScanResult: true },
    )
    leitor
      .start()
      .then(() => setErro(null))
      .catch(() =>
        setErro('Não foi possível abrir a câmera. Verifique se o navegador tem permissão para usar a câmera.'),
      )
    return () => {
      leitor.stop()
      leitor.destroy()
    }
  }, [ativo])

  if (!ativo) return null
  return (
    <div className="leitor">
      <video ref={video} muted playsInline />
      {erro && <p className="aviso erro">{erro}</p>}
    </div>
  )
}
