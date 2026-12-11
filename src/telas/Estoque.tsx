import { useCallback, useEffect, useState } from 'react'
import type { Catalogo, Categoria } from '../lib/dados'
import { reais, reaisCurto } from '../lib/formato'
import { supabase } from '../lib/supabase'

interface Saldo {
  categoria_id: string
  valor_centavos: number
  quantidade: number
}

export function Estoque({ catalogo }: { catalogo: Catalogo }) {
  const [saldos, setSaldos] = useState<Saldo[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [editando, setEditando] = useState<{ categoria: Categoria; valor: number; texto: string } | null>(null)
  const coordenacao = catalogo.papel === 'coordenacao'

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('estoque').select('categoria_id, valor_centavos, quantidade')
    if (error) setErro('Não foi possível carregar o estoque. Verifique a internet.')
    else {
      setErro(null)
      setSaldos(data as Saldo[])
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const valores = [...new Set([...catalogo.faixas, ...(saldos ?? []).map((s) => s.valor_centavos)])].sort((a, b) => a - b)
  const qtd = (c: string, v: number) =>
    saldos?.find((s) => s.categoria_id === c && s.valor_centavos === v)?.quantidade ?? 0
  const totalPecas = (saldos ?? []).reduce((s, x) => s + Math.max(0, x.quantidade), 0)
  const totalValor = (saldos ?? []).reduce((s, x) => s + Math.max(0, x.quantidade) * x.valor_centavos, 0)

  async function salvarAjuste() {
    if (!editando) return
    const n = Number(editando.texto)
    if (!Number.isInteger(n) || n < 0) return
    const { error } = await supabase.rpc('ajustar_estoque', {
      p_categoria: editando.categoria.id,
      p_valor: editando.valor,
      p_quantidade: n,
    })
    if (error) setErro(error.message)
    setEditando(null)
    void carregar()
  }

  return (
    <section className="tela">
      <h2>Estoque</h2>
      {erro && <p className="aviso erro">{erro}</p>}
      {saldos && (
        <>
          <div className="total-grande pequeno">
            <span>{totalPecas} peça(s) em estoque</span>
            <strong>{reais(totalValor)}</strong>
          </div>
          <div className="tabela-rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Categoria</th>
                  {valores.map((v) => (
                    <th key={v}>{reaisCurto(v)}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {catalogo.categorias.map((c) => (
                  <tr key={c.id}>
                    <th>{c.nome}</th>
                    {valores.map((v) => {
                      const q = qtd(c.id, v)
                      return (
                        <td key={v} className={q < 0 ? 'negativo' : ''}>
                          {coordenacao ? (
                            <button
                              type="button"
                              className="celula"
                              onClick={() => setEditando({ categoria: c, valor: v, texto: String(Math.max(0, q)) })}
                            >
                              {q}
                            </button>
                          ) : (
                            q
                          )}
                        </td>
                      )
                    })}
                    <td>
                      <strong>{valores.reduce((s, v) => s + qtd(c.id, v), 0)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {coordenacao && <p className="dica">Toque num número para corrigir a quantidade depois de uma recontagem.</p>}
          {saldos.some((s) => s.quantidade < 0) && (
            <p className="aviso erro">
              Números negativos indicam peças vendidas sem ter dado entrada. Faça a entrada ou corrija na recontagem.
            </p>
          )}
        </>
      )}
      {editando && (
        <div className="modal">
          <div className="modal-caixa">
            <p>
              Recontagem: <strong>{editando.categoria.nome} {reaisCurto(editando.valor)}</strong>
            </p>
            <label className="campo">
              Quantidade real contada
              <input
                type="number"
                min={0}
                autoFocus
                value={editando.texto}
                onChange={(e) => setEditando({ ...editando, texto: e.target.value })}
              />
            </label>
            <div className="acoes">
              <button type="button" className="secundario" onClick={() => setEditando(null)}>
                Cancelar
              </button>
              <button type="button" className="principal" onClick={salvarAjuste}>
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
      <button type="button" className="secundario" onClick={() => void carregar()}>
        Atualizar
      </button>
    </section>
  )
}
