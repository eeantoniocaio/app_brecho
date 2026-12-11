import { useState } from 'react'
import { Leitor } from '../componentes/Leitor'
import { ListaLinhas } from '../componentes/ListaLinhas'
import { QrImagem } from '../componentes/QrImagem'
import type { Catalogo, Categoria } from '../lib/dados'
import { enfileirar } from '../lib/fila'
import { paraCentavos, reais, reaisCurto } from '../lib/formato'
import { interpretar, paraEnvio, pecas, somar, total, type Linha } from '../lib/linhas'
import { gerarPix } from '../lib/pix'
import { bipe } from '../lib/som'

type Forma = 'dinheiro' | 'pix' | 'cartao'
type Etapa = 'lendo' | 'pagamento'

export function Caixa({ catalogo }: { catalogo: Catalogo }) {
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [etapa, setEtapa] = useState<Etapa>('lendo')
  const [forma, setForma] = useState<Forma | null>(null)
  const [recebido, setRecebido] = useState('')
  const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null)
  const [manualCategoria, setManualCategoria] = useState<Categoria | null>(null)
  const [mostrarManual, setMostrarManual] = useState(false)
  const [vendaId, setVendaId] = useState(() => crypto.randomUUID())

  const valorTotal = total(linhas)
  const recebidoCentavos = paraCentavos(recebido)
  const troco = recebidoCentavos != null ? recebidoCentavos - valorTotal : null
  const { conta } = catalogo
  const pixPronto = !!(conta.pix_chave && conta.pix_nome && conta.pix_cidade)

  function aoLer(texto: string) {
    const r = interpretar(texto, catalogo)
    if (!r.ok) {
      bipe(false)
      setAviso({ texto: r.mensagem, tipo: 'erro' })
      return
    }
    bipe()
    setLinhas((ls) => somar(ls, r.categoria, r.valor))
    setAviso({ texto: `+1 ${r.categoria.nome} ${reaisCurto(r.valor)}`, tipo: 'ok' })
  }

  function adicionarManual(valor: number) {
    if (!manualCategoria) return
    setLinhas((ls) => somar(ls, manualCategoria, valor, true))
    setAviso({ texto: `+1 ${manualCategoria.nome} ${reaisCurto(valor)} (manual)`, tipo: 'ok' })
    setMostrarManual(false)
    setManualCategoria(null)
  }

  function limpar() {
    setLinhas([])
    setEtapa('lendo')
    setForma(null)
    setRecebido('')
    setVendaId(crypto.randomUUID())
  }

  function finalizar() {
    if (!forma || linhas.length === 0) return
    if (forma === 'dinheiro' && troco != null && troco < 0) return
    enfileirar({
      tipo: 'venda',
      id: vendaId,
      criadoEm: new Date().toISOString(),
      itens: paraEnvio(linhas),
      forma,
      recebido: forma === 'dinheiro' ? recebidoCentavos : null,
    })
    setAviso({ texto: `Venda de ${reais(valorTotal)} registrada.`, tipo: 'ok' })
    limpar()
  }

  const categoriasAtivas = catalogo.categorias.filter((c) => c.ativa)

  return (
    <section className="tela caixa">
      <div className="total-grande">
        <span>{pecas(linhas)} peça(s)</span>
        <strong>{reais(valorTotal)}</strong>
      </div>

      {aviso && <p className={`aviso ${aviso.tipo}`}>{aviso.texto}</p>}

      {etapa === 'lendo' && (
        <>
          <Leitor aoLer={aoLer} ativo={etapa === 'lendo'} />

          <button type="button" className="secundario" onClick={() => setMostrarManual((m) => !m)}>
            Etiqueta perdida? Lançar na mão
          </button>
          {mostrarManual && (
            <div className="manual">
              <p>1. Categoria</p>
              <div className="botoes-grade">
                {categoriasAtivas.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={manualCategoria?.id === c.id ? 'escolhido' : ''}
                    onClick={() => setManualCategoria(c)}
                  >
                    {c.nome}
                  </button>
                ))}
              </div>
              {manualCategoria && (
                <>
                  <p>2. Valor</p>
                  <div className="botoes-grade">
                    {catalogo.faixas.map((v) => (
                      <button key={v} type="button" className="valor" onClick={() => adicionarManual(v)}>
                        {reaisCurto(v)}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <ListaLinhas linhas={linhas} aoMudar={(l, d) => setLinhas((ls) => somar(ls, l.categoria, l.valor, l.manual, d))} />

          <div className="acoes">
            <button type="button" className="perigo" disabled={linhas.length === 0} onClick={limpar}>
              Cancelar carrinho
            </button>
            <button type="button" className="principal" disabled={linhas.length === 0} onClick={() => setEtapa('pagamento')}>
              Ir para pagamento
            </button>
          </div>
        </>
      )}

      {etapa === 'pagamento' && (
        <div className="pagamento">
          <p>Forma de pagamento</p>
          <div className="botoes-grade tres">
            {(['dinheiro', 'pix', 'cartao'] as Forma[]).map((f) => (
              <button key={f} type="button" className={forma === f ? 'escolhido' : ''} onClick={() => setForma(f)}>
                {f === 'dinheiro' ? 'Dinheiro' : f === 'pix' ? 'Pix' : 'Cartão'}
              </button>
            ))}
          </div>

          {forma === 'dinheiro' && (
            <label className="campo">
              Valor recebido (opcional)
              <input inputMode="decimal" placeholder="Ex.: 50" value={recebido} onChange={(e) => setRecebido(e.target.value)} />
              {troco != null && (
                <span className={troco < 0 ? 'texto-erro' : 'troco'}>
                  {troco < 0 ? `Faltam ${reais(-troco)}` : `Troco: ${reais(troco)}`}
                </span>
              )}
            </label>
          )}

          {forma === 'pix' &&
            (pixPronto ? (
              <PixNaTela
                texto={gerarPix({
                  chave: conta.pix_chave!,
                  nome: conta.pix_nome!,
                  cidade: conta.pix_cidade!,
                  valorCentavos: valorTotal,
                })}
                recebedor={conta.pix_nome!}
              />
            ) : (
              <p className="aviso erro">
                A chave Pix desta conta ainda não foi cadastrada. A coordenação cadastra em Ajustes.
              </p>
            ))}

          {forma === 'cartao' && <p className="dica">Passe o valor de {reais(valorTotal)} na maquininha.</p>}

          {forma && (
            <p className="dica">
              Confira o pagamento antes de tocar em "Compra finalizada". Só então a venda é registrada e as peças saem do
              estoque.
            </p>
          )}

          <div className="acoes">
            <button type="button" className="secundario" onClick={() => setEtapa('lendo')}>
              Voltar ao carrinho
            </button>
            <button
              type="button"
              className="principal"
              disabled={!forma || (forma === 'dinheiro' && troco != null && troco < 0)}
              onClick={finalizar}
            >
              Compra finalizada
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function PixNaTela({ texto, recebedor }: { texto: string; recebedor: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="pix">
      <QrImagem texto={texto} tamanho={260} />
      <p>Recebedor: {recebedor}</p>
      <button
        type="button"
        className="secundario"
        onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado(true))}
      >
        {copiado ? 'Código copiado' : 'Copiar Pix copia e cola'}
      </button>
    </div>
  )
}
