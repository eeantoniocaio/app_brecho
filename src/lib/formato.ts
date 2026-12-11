const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const reais = (centavos: number) => brl.format(centavos / 100)

/** "R$ 10" sem centavos quando o valor é redondo, para etiquetas e botões. */
export const reaisCurto = (centavos: number) =>
  centavos % 100 === 0 ? `R$ ${centavos / 100}` : reais(centavos)

/** Converte "12,50" ou "12.5" em centavos. Retorna null se inválido. */
export function paraCentavos(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!limpo) return null
  const n = Number(limpo)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null
}

export const hojeISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
