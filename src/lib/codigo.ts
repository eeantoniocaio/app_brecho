// Conteúdo do QR Code das etiquetas: BRC1:<conta>:<CATEGORIA>:<centavos>
// Ex.: BRC1:escola:ROUPA:1000 = roupa da Escola de R$ 10,00
export interface CodigoLido {
  conta: string
  categoria: string
  valorCentavos: number
}

export const montarCodigo = (conta: string, categoria: string, valorCentavos: number) =>
  `BRC1:${conta}:${categoria}:${valorCentavos}`

export function lerCodigo(texto: string): CodigoLido | null {
  const m = /^BRC1:([a-z0-9-]+):([A-Z0-9]+):(\d+)$/.exec(texto.trim())
  if (!m) return null
  const valorCentavos = Number(m[3])
  if (!valorCentavos) return null
  return { conta: m[1], categoria: m[2], valorCentavos }
}
