-- Reforça as permissões e a idempotência das funções de escrita.
-- 1. Venda só por caixa ou coordenação; entrada só por estoque ou coordenação.
-- 2. Checagem de papel segura para usuário sem perfil (NULL).
-- 3. Trava por id do lote/venda, para dois envios simultâneos não duplicarem o estoque.

create or replace function public.registrar_venda(
  p_id uuid, p_itens jsonb, p_forma text, p_recebido integer default null, p_criado_em timestamptz default now()
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_conta uuid := public.minha_conta();
  v_total integer;
begin
  if coalesce(public.meu_papel(), '') not in ('coordenacao', 'caixa') then
    raise exception 'Apenas caixa ou coordenação podem registrar vendas';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  if exists (select 1 from public.vendas where id = p_id) then return p_id; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Carrinho vazio';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int, manual boolean)
    left join public.categorias c on c.id = i.categoria_id and c.conta_id = v_conta
    where c.id is null or i.valor_centavos is null or i.valor_centavos <= 0 or i.quantidade is null or i.quantidade <= 0
  ) then
    raise exception 'Item inválido no carrinho';
  end if;

  select sum(i.valor_centavos * i.quantidade) into v_total
  from jsonb_to_recordset(p_itens) as i(valor_centavos int, quantidade int);

  insert into public.vendas (id, conta_id, user_id, total_centavos, forma_pagamento, valor_recebido_centavos, criado_em)
  values (p_id, v_conta, auth.uid(), v_total, p_forma, p_recebido, least(coalesce(p_criado_em, now()), now()));

  insert into public.venda_itens (venda_id, categoria_id, valor_centavos, quantidade, manual)
  select p_id, i.categoria_id, i.valor_centavos, i.quantidade, coalesce(i.manual, false)
  from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int, manual boolean);

  insert into public.movimentos (lote_id, conta_id, categoria_id, valor_centavos, delta, tipo, venda_id, user_id, criado_em)
  select p_id, v_conta, i.categoria_id, i.valor_centavos, -i.quantidade, 'venda', p_id, auth.uid(),
         least(coalesce(p_criado_em, now()), now())
  from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int);

  return p_id;
end $$;

create or replace function public.registrar_entrada(p_lote uuid, p_itens jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_conta uuid := public.minha_conta();
begin
  if coalesce(public.meu_papel(), '') not in ('coordenacao', 'estoque') then
    raise exception 'Apenas estoque ou coordenação podem dar entrada';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_lote::text, 0));
  if exists (select 1 from public.movimentos where lote_id = p_lote) then return p_lote; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Entrada vazia';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int)
    left join public.categorias c on c.id = i.categoria_id and c.conta_id = v_conta
    where c.id is null or i.valor_centavos is null or i.valor_centavos <= 0 or i.quantidade is null or i.quantidade <= 0
  ) then
    raise exception 'Item inválido na entrada';
  end if;
  insert into public.movimentos (lote_id, conta_id, categoria_id, valor_centavos, delta, tipo, user_id)
  select p_lote, v_conta, i.categoria_id, i.valor_centavos, i.quantidade, 'entrada', auth.uid()
  from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int);
  return p_lote;
end $$;

create or replace function public.ajustar_estoque(p_categoria uuid, p_valor integer, p_quantidade integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_conta uuid := public.minha_conta();
  v_atual integer;
begin
  if public.meu_papel() is distinct from 'coordenacao' then raise exception 'Apenas a coordenação pode ajustar o estoque'; end if;
  if not exists (select 1 from public.categorias where id = p_categoria and conta_id = v_conta) then
    raise exception 'Categoria inválida';
  end if;
  if p_quantidade is null or p_quantidade < 0 or p_valor is null or p_valor <= 0 then raise exception 'Quantidade inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_categoria::text || ':' || p_valor, 0));
  select coalesce(sum(delta), 0) into v_atual from public.movimentos
    where conta_id = v_conta and categoria_id = p_categoria and valor_centavos = p_valor;
  if v_atual <> p_quantidade then
    insert into public.movimentos (lote_id, conta_id, categoria_id, valor_centavos, delta, tipo, user_id)
    values (gen_random_uuid(), v_conta, p_categoria, p_valor, p_quantidade - v_atual, 'ajuste', auth.uid());
  end if;
end $$;

create or replace function public.cancelar_venda(p_venda uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_conta uuid := public.minha_conta();
begin
  if public.meu_papel() is distinct from 'coordenacao' then raise exception 'Apenas a coordenação pode cancelar vendas'; end if;
  update public.vendas set status = 'cancelada', cancelada_em = now(), cancelada_por = auth.uid()
    where id = p_venda and conta_id = v_conta and status = 'finalizada';
  if not found then raise exception 'Venda não encontrada ou já cancelada'; end if;
  insert into public.movimentos (lote_id, conta_id, categoria_id, valor_centavos, delta, tipo, venda_id, user_id)
  select gen_random_uuid(), v_conta, categoria_id, valor_centavos, quantidade, 'cancelamento', p_venda, auth.uid()
  from public.venda_itens where venda_id = p_venda;
end $$;

create or replace function public.listar_equipe()
returns table (user_id uuid, email text, nome text, papel text)
language plpgsql security definer set search_path = '' as $$
begin
  if public.meu_papel() is distinct from 'coordenacao' then raise exception 'Apenas a coordenação'; end if;
  return query
    select u.id, u.email::text, p.nome, p.papel
    from auth.users u
    left join public.perfis p on p.user_id = u.id
    where p.user_id is null or p.conta_id = public.minha_conta()
    order by u.created_at;
end $$;

create or replace function public.definir_perfil(p_user uuid, p_papel text, p_nome text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_conta uuid := public.minha_conta();
begin
  if public.meu_papel() is distinct from 'coordenacao' then raise exception 'Apenas a coordenação'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode mudar o seu próprio papel'; end if;
  if exists (select 1 from public.perfis where user_id = p_user and conta_id <> v_conta) then
    raise exception 'Usuário pertence a outra conta';
  end if;
  if p_papel is null then
    delete from public.perfis where user_id = p_user;
  else
    insert into public.perfis (user_id, conta_id, papel, nome) values (p_user, v_conta, p_papel, p_nome)
    on conflict (user_id) do update set papel = excluded.papel, nome = coalesce(excluded.nome, public.perfis.nome);
  end if;
end $$;
