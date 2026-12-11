import { useEffect, useState } from 'react'
import { useQr } from '../componentes/QrImagem'
import { montarCodigo } from '../lib/codigo'
import type { Catalogo } from '../lib/dados'
import { reaisCurto } from '../lib/formato'
import { supabase } from '../lib/supabase'

// Folha A4 com 65 etiquetas de 38,1 x 21,2 mm (5 colunas x 13 linhas), padrão comum de papelaria.
const POR_FOLHA = 65

interface ItemCatalogo {
  conta_slug: string
  conta_nome: string
  categoria_codigo: string
  categoria_nome: string
  faixas: number[]
}

export function Etiquetas({ catalogo }: { catalogo: Catalogo }) {
  // Sem internet, usa só a conta logada (guardada no celular).
  const local: ItemCatalogo[] = catalogo.categorias
    .filter((c) => c.ativa)
    .map((c) => ({
      conta_slug: catalogo.conta.slug,
      conta_nome: catalogo.conta.nome,
      categoria_codigo: c.codigo,
      categoria_nome: c.nome,
      faixas: catalogo.faixas,
    }))
  const [itens, setItens] = useState<ItemCatalogo[]>(local)
  const [contaSlug, setContaSlug] = useState(catalogo.conta.slug)
  const [categoriaCodigo, setCategoriaCodigo] = useState('')
  const [valor, setValor] = useState(0)
  const [quantidade, setQuantidade] = useState(POR_FOLHA)
  const [pular, setPular] = useState(0)

  useEffect(() => {
    supabase.rpc('catalogo_etiquetas').then(({ data, error }) => {
      if (!error && data?.length) setItens(data as ItemCatalogo[])
    })
  }, [])

  const contas = [...new Map(itens.map((i) => [i.conta_slug, i.conta_nome])).entries()]
  const daConta = itens.filter((i) => i.conta_slug === contaSlug)
  const categoria = daConta.find((i) => i.categoria_codigo === categoriaCodigo) ?? daConta[0]
  const faixas = categoria?.faixas ?? []
  const valorAtual = faixas.includes(valor) ? valor : (faixas[0] ?? 0)
  const codigo = categoria ? montarCodigo(categoria.conta_slug, categoria.categoria_codigo, valorAtual) : ''
  const qtd = Math.max(0, Math.min(quantidade, 650))
  const qr = useQr(codigo, 200)
  const vazias = Math.max(0, Math.min(pular, POR_FOLHA - 1))

  return (
    <section className="tela">
      <div className="nao-imprimir">
        <h2>Etiquetas</h2>
        <p className="dica">
          Escolha de quem são as peças, a categoria e o valor, e imprima em folha A4 adesiva de 65 etiquetas (38,1 x 21,2
          mm). Na janela de impressão, use escala 100% e margens "Nenhuma".
        </p>
        <label className="campo">
          De quem são as peças
          <select value={contaSlug} onChange={(e) => setContaSlug(e.target.value)}>
            {contas.map(([slug, nome]) => (
              <option key={slug} value={slug}>
                {nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Categoria
          <select value={categoria?.categoria_codigo ?? ''} onChange={(e) => setCategoriaCodigo(e.target.value)}>
            {daConta.map((c) => (
              <option key={c.categoria_codigo} value={c.categoria_codigo}>
                {c.categoria_nome}
              </option>
            ))}
          </select>
        </label>
        <div className="botoes-grade">
          {faixas.map((v) => (
            <button key={v} type="button" className={`valor ${v === valorAtual ? 'escolhido' : ''}`} onClick={() => setValor(v)}>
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
        {categoria && (
          <p className="dica">
            Estas etiquetas só poderão ser vendidas no caixa de <strong>{categoria.conta_nome}</strong>.
          </p>
        )}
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
                <span className="etiqueta-nome">{categoria.conta_nome}</span>
                <span className="etiqueta-cat">{categoria.categoria_nome}</span>
                <span className="etiqueta-valor">{reaisCurto(valorAtual)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
