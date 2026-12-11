import type { Catalogo, Categoria } from './dados'
import { lerCodigo } from './codigo'
import type { ItemEnvio } from './fila'

export interface Linha {
  chave: string
  categoria: Categoria
  valor: number
  quantidade: number
  manual: boolean
}

export function somar(linhas: Linha[], categoria: Categoria, valor: number, manual = false, delta = 1): Linha[] {
  const chave = `${categoria.id}:${valor}:${manual ? 'm' : 'q'}`
  const existe = linhas.find((l) => l.chave === chave)
  if (!existe) return delta > 0 ? [...linhas, { chave, categoria, valor, quantidade: delta, manual }] : linhas
  return linhas
    .map((l) => (l.chave === chave ? { ...l, quantidade: l.quantidade + delta } : l))
    .filter((l) => l.quantidade > 0)
}

export const total = (linhas: Linha[]) => linhas.reduce((s, l) => s + l.valor * l.quantidade, 0)
export const pecas = (linhas: Linha[]) => linhas.reduce((s, l) => s + l.quantidade, 0)

export const paraEnvio = (linhas: Linha[]): ItemEnvio[] =>
  linhas.map((l) => ({ categoria_id: l.categoria.id, valor_centavos: l.valor, quantidade: l.quantidade, manual: l.manual }))

// Nomes das contas para as mensagens de erro (o caixa não enxerga os dados das outras contas).
const NOMES_CONTAS: Record<string, string> = { escola: 'Antonio Caio', mmp: 'MMP' }

export type Leitura =
  | { ok: true; categoria: Categoria; valor: number }
  | { ok: false; mensagem: string }

/** Interpreta o texto de um QR lido, conferindo conta, categoria e valor. */
export function interpretar(texto: string, catalogo: Catalogo): Leitura {
  const c = lerCodigo(texto)
  if (!c) return { ok: false, mensagem: 'Este QR Code não é uma etiqueta do brechó.' }
  if (c.conta !== catalogo.conta.slug)
    return {
      ok: false,
      mensagem: `Esta peça é de ${NOMES_CONTAS[c.conta] ?? c.conta}, não de ${catalogo.conta.nome}. Ela não pode ser vendida neste caixa.`,
    }
  const categoria = catalogo.categorias.find((k) => k.codigo === c.categoria)
  if (!categoria) return { ok: false, mensagem: `Categoria ${c.categoria} não cadastrada.` }
  return { ok: true, categoria, valor: c.valorCentavos }
}
