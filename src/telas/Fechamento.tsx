import { useCallback, useEffect, useState } from 'react'
import type { Catalogo } from '../lib/dados'
import { aoMudarFila, pendentes } from '../lib/fila'
import { dataHora, hojeISO, reais, reaisCurto } from '../lib/formato'
import { supabase } from '../lib/supabase'

interface Item {
  categoria_id: string
  valor_centavos: number
  quantidade: number
  manual: boolean
}
interface Venda {
  id: string
  total_centavos: number
  forma_pagamento: 'dinheiro' | 'pix' | 'cartao'
  valor_recebido_centavos: number | null
  status: 'finalizada' | 'cancelada'
  criado_em: string
  venda_itens: Item[]
}

const NOME_FORMA = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' }

export function Fechamento({ catalogo }: { catalogo: Catalogo }) {
  const [inicio, setInicio] = useState(hojeISO())
  const [fim, setFim] = useState(hojeISO())
  const [vendas, setVendas] = useState<Venda[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [naFila, setNaFila] = useState(pendentes().length)
  const coordenacao = catalogo.papel === 'coordenacao'

  useEffect(() => aoMudarFila(() => setNaFila(pendentes().length)), [])

  const carregar = useCallback(async () => {
    const de = new Date(`${inicio}T00:00:00`)
    const ate = new Date(`${fim}T00:00:00`)
    ate.setDate(ate.getDate() + 1)
    const { data, error } = await supabase
      .from('vendas')
      .select('id, total_centavos, forma_pagamento, valor_recebido_centavos, status, criado_em, venda_itens(categoria_id, valor_centavos, quantidade, manual)')
      .gte('criado_em', de.toISOString())
      .lt('criado_em', ate.toISOString())
      .order('criado_em', { ascending: false })
    if (error) setErro('Não foi possível carregar as vendas. Verifique a internet.')
    else {
      setErro(null)
      setVendas(data as Venda[])
    }
  }, [inicio, fim])

  useEffect(() => {
    void carregar()
  }, [carregar, naFila])

  const nomeCat = (id: string) => catalogo.categorias.find((c) => c.id === id)?.nome ?? '?'
  const validas = (vendas ?? []).filter((v) => v.status === 'finalizada')
  const canceladas = (vendas ?? []).filter((v) => v.status === 'cancelada')
  const totalGeral = validas.reduce((s, v) => s + v.total_centavos, 0)
  const porForma = (['dinheiro', 'pix', 'cartao'] as const).map((f) => ({
    forma: f,
    qtd: validas.filter((v) => v.forma_pagamento === f).length,
    total: validas.filter((v) => v.forma_pagamento === f).reduce((s, v) => s + v.total_centavos, 0),
  }))
  const itens = validas.flatMap((v) => v.venda_itens)
  const porCategoria = new Map<string, { pecas: number; total: number; faixas: Map<number, number> }>()
  for (const i of itens) {
    const c = porCategoria.get(i.categoria_id) ?? { pecas: 0, total: 0, faixas: new Map() }
    c.pecas += i.quantidade
    c.total += i.quantidade * i.valor_centavos
    c.faixas.set(i.valor_centavos, (c.faixas.get(i.valor_centavos) ?? 0) + i.quantidade)
    porCategoria.set(i.categoria_id, c)
  }
  const pecasTotal = itens.reduce((s, i) => s + i.quantidade, 0)
  const manuais = itens.filter((i) => i.manual).reduce((s, i) => s + i.quantidade, 0)

  async function cancelar(v: Venda) {
    if (!window.confirm(`Cancelar a venda de ${reais(v.total_centavos)} de ${dataHora(v.criado_em)}? As peças voltam ao estoque.`))
      return
    const { error } = await supabase.rpc('cancelar_venda', { p_venda: v.id })
    if (error) setErro(error.message)
    void carregar()
  }

  function exportar() {
    const linhas = [['data', 'venda', 'situacao', 'pagamento', 'categoria', 'valor', 'quantidade', 'subtotal', 'lancado_na_mao']]
    for (const v of vendas ?? [])
      for (const i of v.venda_itens)
        linhas.push([
          new Date(v.criado_em).toLocaleString('pt-BR'),
          v.id.slice(0, 8),
          v.status,
          NOME_FORMA[v.forma_pagamento],
          nomeCat(i.categoria_id),
          (i.valor_centavos / 100).toFixed(2).replace('.', ','),
          String(i.quantidade),
          ((i.valor_centavos * i.quantidade) / 100).toFixed(2).replace('.', ','),
          i.manual ? 'sim' : 'nao',
        ])
    const csv = '﻿' + linhas.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `vendas-${catalogo.conta.slug}-${inicio}-a-${fim}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <section className="tela">
      <h2>Fechamento e relatórios</h2>
      <div className="periodo">
        <label className="campo">
          De
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
        <label className="campo">
          Até
          <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
      </div>
      {naFila > 0 && (
        <p className="aviso erro">
          {naFila} registro(s) deste celular ainda não foram enviados. Conecte à internet antes de fechar o caixa.
        </p>
      )}
      {erro && <p className="aviso erro">{erro}</p>}

      {vendas && (
        <>
          <div className="total-grande">
            <span>
              {validas.length} venda(s), {pecasTotal} peça(s)
            </span>
            <strong>{reais(totalGeral)}</strong>
          </div>

          <h3>Por forma de pagamento</h3>
          <table className="tabela">
            <tbody>
              {porForma.map((f) => (
                <tr key={f.forma}>
                  <th>{NOME_FORMA[f.forma]}</th>
                  <td>{f.qtd} venda(s)</td>
                  <td>{reais(f.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {validas.length > 0 && <p className="dica">Ticket médio: {reais(Math.round(totalGeral / validas.length))}</p>}

          <h3>Por categoria e valor</h3>
          {porCategoria.size === 0 ? (
            <p className="vazio">Sem vendas no período.</p>
          ) : (
            <table className="tabela">
              <tbody>
                {[...porCategoria.entries()]
                  .sort((a, b) => b[1].total - a[1].total)
                  .map(([id, c]) => (
                    <tr key={id}>
                      <th>{nomeCat(id)}</th>
                      <td>
                        {[...c.faixas.entries()]
                          .sort((a, b) => a[0] - b[0])
                          .map(([v, q]) => `${q} de ${reaisCurto(v)}`)
                          .join(', ')}
                      </td>
                      <td>{reais(c.total)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          <h3>Ocorrências</h3>
          <ul className="lista-simples">
            <li>{manuais} peça(s) lançada(s) na mão, sem leitura de etiqueta</li>
            <li>{canceladas.length} venda(s) cancelada(s)</li>
          </ul>

          <button type="button" className="secundario" onClick={exportar} disabled={(vendas ?? []).length === 0}>
            Exportar planilha (CSV)
          </button>

          <h3>Vendas</h3>
          <ul className="vendas">
            {vendas.map((v) => (
              <li key={v.id} className={v.status === 'cancelada' ? 'cancelada' : ''}>
                <div>
                  <strong>{reais(v.total_centavos)}</strong> · {NOME_FORMA[v.forma_pagamento]} · {dataHora(v.criado_em)}
                  {v.status === 'cancelada' && ' · cancelada'}
                  <div className="dica">
                    {v.venda_itens.map((i) => `${i.quantidade}x ${nomeCat(i.categoria_id)} ${reaisCurto(i.valor_centavos)}`).join(', ')}
                  </div>
                </div>
                {coordenacao && v.status === 'finalizada' && (
                  <button type="button" className="perigo pequeno" onClick={() => void cancelar(v)}>
                    Cancelar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
