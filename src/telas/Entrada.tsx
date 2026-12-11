import { useState } from 'react'
import { Leitor } from '../componentes/Leitor'
import { ListaLinhas } from '../componentes/ListaLinhas'
import type { Catalogo } from '../lib/dados'
import { enfileirar } from '../lib/fila'
import { reaisCurto } from '../lib/formato'
import { interpretar, paraEnvio, pecas, somar, type Linha } from '../lib/linhas'
import { bipe } from '../lib/som'

export function Entrada({ catalogo }: { catalogo: Catalogo }) {
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null)
  const [lote, setLote] = useState(() => crypto.randomUUID())

  function aoLer(texto: string) {
    const r = interpretar(texto, catalogo)
    if (!r.ok) {
      bipe(false)
      setAviso({ texto: r.mensagem, tipo: 'erro' })
      return
    }
    bipe()
    setLinhas((ls) => somar(ls, r.categoria, r.valor))
    setAviso({ texto: `+1 ${r.categoria.nome} ${reaisCurto(r.valor)} no estoque`, tipo: 'ok' })
  }

  function confirmar() {
    enfileirar({
      tipo: 'entrada',
      id: lote,
      criadoEm: new Date().toISOString(),
      itens: paraEnvio(linhas).map(({ manual: _m, ...i }) => i),
    })
    setAviso({ texto: `Entrada de ${pecas(linhas)} peça(s) registrada.`, tipo: 'ok' })
    setLinhas([])
    setLote(crypto.randomUUID())
  }

  return (
    <section className="tela">
      <h2>Entrada no estoque</h2>
      <p className="dica">
        Leia a etiqueta já colada em cada roupa e separe a peça lida. Se ler a mesma peça duas vezes, use o botão − para
        corrigir.
      </p>
      {aviso && <p className={`aviso ${aviso.tipo}`}>{aviso.texto}</p>}
      <Leitor aoLer={aoLer} ativo />
      <div className="total-grande pequeno">
        <span>Nesta entrada</span>
        <strong>{pecas(linhas)} peça(s)</strong>
      </div>
      <ListaLinhas
        linhas={linhas}
        mostrarSubtotal={false}
        aoMudar={(l, d) => setLinhas((ls) => somar(ls, l.categoria, l.valor, false, d))}
      />
      <div className="acoes">
        <button type="button" className="perigo" disabled={linhas.length === 0} onClick={() => setLinhas([])}>
          Descartar
        </button>
        <button type="button" className="principal" disabled={linhas.length === 0} onClick={confirmar}>
          Confirmar entrada
        </button>
      </div>
    </section>
  )
}
