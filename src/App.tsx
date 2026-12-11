import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { carregarCatalogo, catalogoGuardado, esquecerCatalogo, type Catalogo, type Papel } from './lib/dados'
import { aoMudarFila, enviarFila, pendentes } from './lib/fila'
import { supabase } from './lib/supabase'
import { Ajustes } from './telas/Ajustes'
import { Caixa } from './telas/Caixa'
import { Entrada } from './telas/Entrada'
import { Estoque } from './telas/Estoque'
import { Etiquetas } from './telas/Etiquetas'
import { Fechamento } from './telas/Fechamento'
import { Login } from './telas/Login'

type Aba = 'caixa' | 'entrada' | 'etiquetas' | 'estoque' | 'fechamento' | 'ajustes'

const ABAS: { id: Aba; nome: string; papeis: Papel[] }[] = [
  { id: 'caixa', nome: 'Caixa', papeis: ['coordenacao', 'caixa'] },
  { id: 'entrada', nome: 'Entrada', papeis: ['coordenacao', 'estoque'] },
  { id: 'etiquetas', nome: 'Etiquetas', papeis: ['coordenacao', 'estoque'] },
  { id: 'estoque', nome: 'Estoque', papeis: ['coordenacao', 'caixa', 'estoque'] },
  { id: 'fechamento', nome: 'Fechamento', papeis: ['coordenacao', 'caixa'] },
  { id: 'ajustes', nome: 'Ajustes', papeis: ['coordenacao', 'caixa', 'estoque'] },
]

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [catalogo, setCatalogo] = useState<Catalogo | null>(catalogoGuardado())
  const [semPerfil, setSemPerfil] = useState(false)
  const [aba, setAba] = useState<Aba | null>(null)
  const [naFila, setNaFila] = useState(pendentes().length)
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    const tirar = aoMudarFila(() => setNaFila(pendentes().length))
    void enviarFila()
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      tirar()
    }
  }, [])

  const userId = sessao?.user.id
  const atualizar = useCallback(async () => {
    if (!userId) return
    try {
      const r = await carregarCatalogo(userId)
      if (r === 'sem-perfil') {
        setSemPerfil(true)
        setCatalogo(null)
      } else {
        setSemPerfil(false)
        setCatalogo(r)
      }
    } catch {
      /* sem internet: continua com os dados guardados no celular */
    }
  }, [userId])

  useEffect(() => {
    if (sessao === null) {
      esquecerCatalogo()
      setCatalogo(null)
      setSemPerfil(false)
    } else if (userId) void atualizar()
  }, [sessao, userId, atualizar])

  if (sessao === undefined) return <p className="carregando">Carregando…</p>
  if (!sessao) return <Login />
  if (semPerfil)
    return (
      <section className="tela">
        <h2>Acesso pendente</h2>
        <p>Seu usuário ({sessao.user.email}) ainda não tem papel definido. Peça à coordenação para liberar em Ajustes &gt; Equipe.</p>
        <button type="button" className="secundario" onClick={() => void atualizar()}>
          Tentar de novo
        </button>
        <button type="button" className="secundario" onClick={() => void supabase.auth.signOut()}>
          Sair
        </button>
      </section>
    )
  if (!catalogo) return <p className="carregando">Carregando dados da conta…</p>

  const abas = ABAS.filter((a) => a.papeis.includes(catalogo.papel))
  const atual = aba && abas.some((a) => a.id === aba) ? aba : abas[0].id

  return (
    <div className="app">
      <header className="topo nao-imprimir">
        <span className="marca">Brechó · {catalogo.conta.nome}</span>
        <span className={`status ${online ? '' : 'offline'}`}>
          {online ? 'online' : 'sem internet'}
          {naFila > 0 && ` · ${naFila} a enviar`}
        </span>
      </header>
      <main>
        {atual === 'caixa' && <Caixa catalogo={catalogo} />}
        {atual === 'entrada' && <Entrada catalogo={catalogo} />}
        {atual === 'etiquetas' && <Etiquetas catalogo={catalogo} />}
        {atual === 'estoque' && <Estoque catalogo={catalogo} />}
        {atual === 'fechamento' && <Fechamento catalogo={catalogo} />}
        {atual === 'ajustes' && <Ajustes catalogo={catalogo} aoAtualizar={() => void atualizar()} />}
      </main>
      <nav className="abas nao-imprimir">
        {abas.map((a) => (
          <button key={a.id} type="button" className={a.id === atual ? 'ativa' : ''} onClick={() => setAba(a.id)}>
            {a.nome}
          </button>
        ))}
      </nav>
    </div>
  )
}
