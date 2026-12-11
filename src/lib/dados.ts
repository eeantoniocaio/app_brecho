// Dados da conta logada (conta, categorias, faixas, papel), guardados também
// no celular para o app abrir mesmo sem internet.
import { supabase } from './supabase'

export type Papel = 'coordenacao' | 'caixa' | 'estoque'

export interface Conta {
  id: string
  nome: string
  slug: string
  pix_chave: string | null
  pix_nome: string | null
  pix_cidade: string | null
}

export interface Categoria {
  id: string
  nome: string
  codigo: string
  ativa: boolean
}

export interface Catalogo {
  conta: Conta
  papel: Papel
  nomeUsuario: string | null
  categorias: Categoria[]
  faixas: number[]
}

const CHAVE = 'brecho.catalogo'

export function catalogoGuardado(): Catalogo | null {
  try {
    const c = localStorage.getItem(CHAVE)
    return c ? (JSON.parse(c) as Catalogo) : null
  } catch {
    return null
  }
}

export function esquecerCatalogo() {
  localStorage.removeItem(CHAVE)
}

export async function carregarCatalogo(userId: string): Promise<Catalogo | 'sem-perfil'> {
  const { data: perfil, error: e1 } = await supabase
    .from('perfis')
    .select('papel, nome, conta_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (e1) throw e1
  if (!perfil) return 'sem-perfil'
  const [conta, categorias, faixas] = await Promise.all([
    supabase.from('contas').select('id, nome, slug, pix_chave, pix_nome, pix_cidade').eq('id', perfil.conta_id).single(),
    supabase.from('categorias').select('id, nome, codigo, ativa').order('criado_em'),
    supabase.from('faixas').select('valor_centavos').order('valor_centavos'),
  ])
  for (const r of [conta, categorias, faixas]) if (r.error) throw r.error
  const catalogo: Catalogo = {
    conta: conta.data as Conta,
    papel: perfil.papel as Papel,
    nomeUsuario: perfil.nome,
    categorias: (categorias.data ?? []) as Categoria[],
    faixas: (faixas.data ?? []).map((f) => f.valor_centavos as number),
  }
  localStorage.setItem(CHAVE, JSON.stringify(catalogo))
  return catalogo
}
