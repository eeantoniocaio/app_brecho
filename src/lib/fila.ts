// Fila de envios: vendas e entradas são gravadas primeiro no celular e
// enviadas ao banco assim que houver internet. Cada envio tem um id próprio,
// então repetir o envio nunca duplica a venda.
import { supabase } from './supabase'

export type Envio =
  | { tipo: 'venda'; id: string; criadoEm: string; itens: ItemEnvio[]; forma: string; recebido: number | null }
  | { tipo: 'entrada'; id: string; criadoEm: string; itens: ItemEnvio[] }

export interface ItemEnvio {
  categoria_id: string
  valor_centavos: number
  quantidade: number
  manual?: boolean
}

interface Pendente {
  envio: Envio
  erro?: string
}

const CHAVE = 'brecho.fila'
const ouvintes = new Set<() => void>()
let enviando = false

function ler(): Pendente[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? '[]')
  } catch {
    return []
  }
}

function gravar(lista: Pendente[]) {
  localStorage.setItem(CHAVE, JSON.stringify(lista))
  ouvintes.forEach((f) => f())
}

export const pendentes = () => ler()

export function aoMudarFila(f: () => void) {
  ouvintes.add(f)
  return () => {
    ouvintes.delete(f)
  }
}

export function enfileirar(envio: Envio) {
  gravar([...ler(), { envio }])
  void enviarFila()
}

export function descartar(id: string) {
  gravar(ler().filter((p) => p.envio.id !== id))
}

const ehFalhaDeRede = (msg: string) => /fetch|network|Failed|timeout|offline/i.test(msg)

export async function enviarFila() {
  if (enviando || !navigator.onLine) return
  enviando = true
  try {
    for (const p of ler()) {
      const e = p.envio
      const { error } =
        e.tipo === 'venda'
          ? await supabase.rpc('registrar_venda', {
              p_id: e.id,
              p_itens: e.itens,
              p_forma: e.forma,
              p_recebido: e.recebido,
              p_criado_em: e.criadoEm,
            })
          : await supabase.rpc('registrar_entrada', { p_lote: e.id, p_itens: e.itens })
      if (!error) {
        gravar(ler().filter((x) => x.envio.id !== e.id))
      } else if (ehFalhaDeRede(error.message)) {
        break
      } else {
        gravar(ler().map((x) => (x.envio.id === e.id ? { ...x, erro: error.message } : x)))
      }
    }
  } finally {
    enviando = false
  }
}

window.addEventListener('online', () => void enviarFila())
setInterval(() => void enviarFila(), 30_000)
