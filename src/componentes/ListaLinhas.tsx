import { reaisCurto } from '../lib/formato'
import type { Linha } from '../lib/linhas'

interface Props {
  linhas: Linha[]
  aoMudar: (linha: Linha, delta: number) => void
  mostrarSubtotal?: boolean
}

export function ListaLinhas({ linhas, aoMudar, mostrarSubtotal = true }: Props) {
  if (linhas.length === 0) return <p className="vazio">Nenhuma peça lida ainda.</p>
  return (
    <ul className="linhas">
      {linhas.map((l) => (
        <li key={l.chave}>
          <div className="linha-nome">
            <strong>{l.categoria.nome}</strong> {reaisCurto(l.valor)}
            {l.manual && <span className="etiqueta-manual">manual</span>}
          </div>
          <div className="linha-qtd">
            <button type="button" onClick={() => aoMudar(l, -1)} aria-label="Tirar uma">−</button>
            <span>{l.quantidade}</span>
            <button type="button" onClick={() => aoMudar(l, 1)} aria-label="Somar uma">+</button>
          </div>
          {mostrarSubtotal && <div className="linha-sub">{reaisCurto(l.valor * l.quantidade)}</div>}
        </li>
      ))}
    </ul>
  )
}
