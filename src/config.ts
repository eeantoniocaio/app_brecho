// Endereço e chave pública do Supabase. A chave "publishable" pode ficar no código:
// quem protege os dados são as regras de acesso (RLS) do banco.
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://tnblsayhgqogryynljrl.supabase.co'
export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable__YGb_HKtHPVoPwoBDstppg_tACNl-DQ'
