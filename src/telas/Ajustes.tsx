import { useEffect, useState } from 'react'
import type { Catalogo } from '../lib/dados'
import { aoMudarFila, descartar, enviarFila, pendentes } from '../lib/fila'
import { supabase } from '../lib/supabase'

interface Membro {
  user_id: string
  email: string
  nome: string | null
  papel: string | null
}

const PAPEIS: Record<string, string> = { coordenacao: 'Coordenação', caixa: 'Caixa', estoque: 'Estoque' }

export function Ajustes({ catalogo, aoAtualizar }: { catalogo: Catalogo; aoAtualizar: () => void }) {
  const coordenacao = catalogo.papel === 'coordenacao'
  return (
    <section className="tela">
      <h2>Ajustes</h2>
      <p>
        Conta: <strong>{catalogo.conta.nome}</strong> · Seu papel: <strong>{PAPEIS[catalogo.papel]}</strong>
      </p>
      <Fila />
      <TrocarSenha />
      {coordenacao && (
        <>
          <Pix catalogo={catalogo} aoAtualizar={aoAtualizar} />
          <Categorias catalogo={catalogo} aoAtualizar={aoAtualizar} />
          <Equipe />
        </>
      )}
      <button type="button" className="secundario" onClick={() => void supabase.auth.signOut()}>
        Sair da conta
      </button>
    </section>
  )
}

function Fila() {
  const [lista, setLista] = useState(pendentes())
  useEffect(() => aoMudarFila(() => setLista(pendentes())), [])
  if (lista.length === 0) return <p className="aviso ok">Todos os registros deste celular já foram enviados.</p>
  return (
    <div className="bloco">
      <h3>Aguardando envio ({lista.length})</h3>
      <ul className="lista-simples">
        {lista.map((p) => (
          <li key={p.envio.id}>
            {p.envio.tipo === 'venda' ? 'Venda' : 'Entrada'} de {new Date(p.envio.criadoEm).toLocaleString('pt-BR')}
            {p.erro && (
              <>
                <span className="texto-erro"> · erro: {p.erro}</span>{' '}
                <button type="button" className="perigo pequeno" onClick={() => descartar(p.envio.id)}>
                  Descartar
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="secundario" onClick={() => void enviarFila()}>
        Tentar enviar agora
      </button>
    </div>
  )
}

function Pix({ catalogo, aoAtualizar }: { catalogo: Catalogo; aoAtualizar: () => void }) {
  const [chave, setChave] = useState(catalogo.conta.pix_chave ?? '')
  const [nome, setNome] = useState(catalogo.conta.pix_nome ?? '')
  const [cidade, setCidade] = useState(catalogo.conta.pix_cidade ?? '')
  const [msg, setMsg] = useState<string | null>(null)

  async function salvar() {
    const { error } = await supabase
      .from('contas')
      .update({ pix_chave: chave.trim() || null, pix_nome: nome.trim() || null, pix_cidade: cidade.trim() || null })
      .eq('id', catalogo.conta.id)
    setMsg(error ? error.message : 'Pix salvo.')
    if (!error) aoAtualizar()
  }

  return (
    <div className="bloco">
      <h3>Pix desta conta</h3>
      <p className="dica">Use a chave da conta que recebe (CNPJ, e-mail, telefone ou chave aleatória), nunca uma conta pessoal.</p>
      <label className="campo">
        Chave Pix
        <input value={chave} onChange={(e) => setChave(e.target.value)} placeholder="Ex.: 12.345.678/0001-90" />
      </label>
      <label className="campo">
        Nome do recebedor (até 25 letras)
        <input value={nome} maxLength={25} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: APM Escola Estadual" />
      </label>
      <label className="campo">
        Cidade do recebedor
        <input value={cidade} maxLength={15} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: Sao Paulo" />
      </label>
      <p className="dica">Para a chave CNPJ, digite só os números. Para telefone, use o formato +5511999999999.</p>
      <button type="button" className="principal" onClick={() => void salvar()}>
        Salvar Pix
      </button>
      {msg && <p className="dica">{msg}</p>}
    </div>
  )
}

function Categorias({ catalogo, aoAtualizar }: { catalogo: Catalogo; aoAtualizar: () => void }) {
  const [nome, setNome] = useState('')
  const [codigo, setCodigo] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  async function criar() {
    const cod = codigo.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!nome.trim() || !cod) return setMsg('Preencha o nome e o código.')
    const { error } = await supabase.from('categorias').insert({ conta_id: catalogo.conta.id, nome: nome.trim(), codigo: cod })
    setMsg(error ? (error.code === '23505' ? 'Já existe uma categoria com esse código.' : error.message) : 'Categoria criada.')
    if (!error) {
      setNome('')
      setCodigo('')
      aoAtualizar()
    }
  }

  async function alternar(id: string, ativa: boolean) {
    const { error } = await supabase.from('categorias').update({ ativa: !ativa }).eq('id', id)
    if (error) setMsg(error.message)
    else aoAtualizar()
  }

  return (
    <div className="bloco">
      <h3>Categorias</h3>
      <ul className="lista-simples">
        {catalogo.categorias.map((c) => (
          <li key={c.id}>
            {c.nome} <code>{c.codigo}</code> {!c.ativa && '(desativada)'}{' '}
            <button type="button" className="secundario pequeno" onClick={() => void alternar(c.id, c.ativa)}>
              {c.ativa ? 'Desativar' : 'Ativar'}
            </button>
          </li>
        ))}
      </ul>
      <label className="campo">
        Nova categoria
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Livros" />
      </label>
      <label className="campo">
        Código curto (vai no QR, sem espaço nem acento)
        <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Ex.: LIVRO" />
      </label>
      <button type="button" className="secundario" onClick={() => void criar()}>
        Criar categoria
      </button>
      <p className="dica">O código não pode mudar depois, porque já estará impresso nas etiquetas.</p>
      {msg && <p className="dica">{msg}</p>}
    </div>
  )
}

function Equipe() {
  const [membros, setMembros] = useState<Membro[]>([])
  const [msg, setMsg] = useState<string | null>(null)

  async function carregar() {
    const { data, error } = await supabase.rpc('listar_equipe')
    if (error) setMsg(error.message)
    else setMembros(data as Membro[])
  }

  useEffect(() => {
    void carregar()
  }, [])

  async function mudar(m: Membro, papel: string) {
    const { error } = await supabase.rpc('definir_perfil', { p_user: m.user_id, p_papel: papel || null, p_nome: null })
    setMsg(error ? error.message : null)
    void carregar()
  }

  return (
    <div className="bloco">
      <h3>Equipe</h3>
      <p className="dica">
        Para incluir alguém, crie o usuário no Supabase (Authentication &gt; Users &gt; Add user) e depois escolha o papel aqui.
      </p>
      <ul className="lista-simples">
        {membros.map((m) => (
          <li key={m.user_id}>
            {m.email}{' '}
            <select value={m.papel ?? ''} onChange={(e) => void mudar(m, e.target.value)}>
              <option value="">Sem acesso</option>
              <option value="caixa">Caixa</option>
              <option value="estoque">Estoque</option>
              <option value="coordenacao">Coordenação</option>
            </select>
          </li>
        ))}
      </ul>
      {msg && <p className="aviso erro">{msg}</p>}
    </div>
  )
}

function TrocarSenha() {
  const [senha, setSenha] = useState('')
  const [repetir, setRepetir] = useState('')
  const [msg, setMsg] = useState<{ texto: string; ok: boolean } | null>(null)

  async function salvar() {
    if (senha.length < 8) return setMsg({ texto: 'A senha precisa ter pelo menos 8 caracteres.', ok: false })
    if (senha !== repetir) return setMsg({ texto: 'As duas senhas não são iguais.', ok: false })
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) setMsg({ texto: error.message, ok: false })
    else {
      setSenha('')
      setRepetir('')
      setMsg({ texto: 'Senha trocada.', ok: true })
    }
  }

  return (
    <div className="bloco">
      <h3>Trocar minha senha</h3>
      <label className="campo">
        Nova senha
        <input type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      </label>
      <label className="campo">
        Repita a nova senha
        <input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
      </label>
      <button type="button" className="secundario" onClick={() => void salvar()}>
        Salvar nova senha
      </button>
      {msg && <p className={`aviso ${msg.ok ? 'ok' : 'erro'}`}>{msg.texto}</p>}
    </div>
  )
}
