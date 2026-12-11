import { useState } from 'react'
import { useQr } from '../componentes/QrImagem'
import { montarCodigo } from '../lib/codigo'
import type { Catalogo } from '../lib/dados'
import { reaisCurto } from '../lib/formato'

// Folha A4 com 65 etiquetas de 38,1 x 21,2 mm (5 colunas x 13 linhas), padrão comum de papelaria.
const POR_FOLHA = 65

// Nomes que podem sair impressos na etiqueta.
const NOMES = ['Antônio Caio', 'MMP']

export function Etiquetas({ catalogo }: { catalogo: Catalogo }) {
  const ativas = catalogo.categorias.filter((c) => c.ativa)
  const [categoriaId, setCategoriaId] = useState(ativas[0]?.id ?? '')
  const [valor, setValor] = useState(catalogo.faixas[0] ?? 0)
  const [quantidade, setQuantidade] = useState(POR_FOLHA)
  const [pular, setPular] = useState(0)
  const [nome, setNome] = useState(() => {
    const salvo = localStorage.getItem('brecho.nomeEtiqueta')
    return salvo && NOMES.includes(salvo) ? salvo : NOMES[0]
  })

  function mudarNome(valor: string) {
    setNome(valor)
    localStorage.setItem('brecho.nomeEtiqueta', valor)
  }

  const categoria = ativas.find((c) => c.id === categoriaId)
  const codigo = categoria ? montarCodigo(catalogo.conta.slug, categoria.codigo, valor) : ''
  const qtd = Math.max(0, Math.min(quantidade, 650))
  const qr = useQr(codigo, 200)
  const vazias = Math.max(0, Math.min(pular, POR_FOLHA - 1))

  return (
    <section className="tela">
      <div className="nao-imprimir">
        <h2>Etiquetas</h2>
        <p className="dica">
          Escolha a categoria e o valor e imprima em folha A4 adesiva de 65 etiquetas (38,1 x 21,2 mm). Na janela de
          impressão, use escala 100% e margens "Nenhuma".
        </p>
        <label className="campo">
          Nome na etiqueta
          <select value={nome} onChange={(e) => mudarNome(e.target.value)}>
            {NOMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Categoria
          <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            {ativas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <div className="botoes-grade">
          {catalogo.faixas.map((v) => (
            <button key={v} type="button" className={`valor ${v === valor ? 'escolhido' : ''}`} onClick={() => setValor(v)}>
              {reaisCurto(v)}
            </button>
          ))}
        </div>
        <label className="campo">
          Quantidade de etiquetas
          <input type="number" min={1} max={650} value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))} />
        </label>
        <label className="campo">
          Pular etiquetas já usadas no início da folha
          <input type="number" min={0} max={64} value={pular} onChange={(e) => setPular(Number(e.target.value))} />
        </label>
        <button type="button" className="principal" disabled={!categoria || qtd === 0} onClick={() => window.print()}>
          Imprimir {qtd} etiqueta(s)
        </button>
        <p className="dica">Prévia:</p>
      </div>

      {categoria && (
        <div className="folha-etiquetas">
          {Array.from({ length: vazias }, (_, i) => (
            <div key={`v${i}`} className="etiqueta vazia" />
          ))}
          {Array.from({ length: qtd }, (_, i) => (
            <div key={i} className="etiqueta">
              {qr && <img src={qr} alt="" className="etiqueta-qr" />}
              <div className="etiqueta-texto">
                <span className="etiqueta-nome">{nome}</span>
                <span className="etiqueta-cat">{categoria.nome}</span>
                <span className="etiqueta-valor">{reaisCurto(valor)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
