-- Para imprimir etiquetas de qualquer conta (Antonio Caio ou MMP), quem cuida de estoque
-- ou coordena vê nomes, categorias e faixas de todas as contas. Nada de Pix ou vendas.
create or replace function public.catalogo_etiquetas()
returns table (conta_slug text, conta_nome text, categoria_codigo text, categoria_nome text, faixas integer[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.meu_papel(), '') not in ('coordenacao', 'estoque') then
    raise exception 'Apenas estoque ou coordenação';
  end if;
  return query
    select c.slug, c.nome, k.codigo, k.nome,
      (select coalesce(array_agg(f.valor_centavos order by f.valor_centavos), '{}') from public.faixas f where f.conta_id = c.id)
    from public.contas c
    join public.categorias k on k.conta_id = c.id and k.ativa
    order by c.criado_em, k.criado_em;
end $$;
revoke execute on function public.catalogo_etiquetas() from public, anon;
grant execute on function public.catalogo_etiquetas() to authenticated;
