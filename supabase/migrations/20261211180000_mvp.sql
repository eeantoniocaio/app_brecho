-- Brechó Escolar: esquema do MVP
-- Estoque contado por conta x categoria x valor (QR por categoria e valor).
-- Já preparado para várias contas (Escola, Associação), cada uma com seu Pix.

create extension if not exists pgcrypto;

-- Contas: quem é dono dos produtos e recebe o Pix
create table public.contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  pix_chave text,
  pix_nome text,
  pix_cidade text,
  criado_em timestamptz not null default now()
);

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references public.contas(id) on delete cascade,
  nome text not null,
  codigo text not null check (codigo ~ '^[A-Z0-9]+$'),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (conta_id, codigo)
);

-- Faixas de preço fixas de cada conta (em centavos)
create table public.faixas (
  conta_id uuid not null references public.contas(id) on delete cascade,
  valor_centavos integer not null check (valor_centavos > 0),
  primary key (conta_id, valor_centavos)
);

-- Perfil de cada usuário: a que conta pertence e o que pode fazer
create table public.perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  conta_id uuid not null references public.contas(id) on delete cascade,
  papel text not null check (papel in ('coordenacao', 'caixa', 'estoque')),
  nome text,
  criado_em timestamptz not null default now()
);

create table public.vendas (
  id uuid primary key,
  conta_id uuid not null references public.contas(id),
  user_id uuid references auth.users(id) on delete set null,
  total_centavos integer not null check (total_centavos >= 0),
  forma_pagamento text not null check (forma_pagamento in ('dinheiro', 'pix', 'cartao')),
  valor_recebido_centavos integer,
  status text not null default 'finalizada' check (status in ('finalizada', 'cancelada')),
  criado_em timestamptz not null default now(),
  cancelada_em timestamptz,
  cancelada_por uuid references auth.users(id) on delete set null
);
create index vendas_conta_data on public.vendas (conta_id, criado_em);

create table public.venda_itens (
  id bigint generated always as identity primary key,
  venda_id uuid not null references public.vendas(id) on delete cascade,
  categoria_id uuid not null references public.categorias(id),
  valor_centavos integer not null check (valor_centavos > 0),
  quantidade integer not null check (quantidade > 0),
  manual boolean not null default false
);
create index venda_itens_venda on public.venda_itens (venda_id);

-- Todo movimento de estoque: entrada, venda, ajuste (recontagem), cancelamento
create table public.movimentos (
  id bigint generated always as identity primary key,
  lote_id uuid not null,
  conta_id uuid not null references public.contas(id),
  categoria_id uuid not null references public.categorias(id),
  valor_centavos integer not null check (valor_centavos > 0),
  delta integer not null,
  tipo text not null check (tipo in ('entrada', 'venda', 'ajuste', 'cancelamento')),
  venda_id uuid references public.vendas(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index movimentos_conta on public.movimentos (conta_id, categoria_id, valor_centavos);
create index movimentos_lote on public.movimentos (lote_id);

-- Funções auxiliares
create or replace function public.minha_conta() returns uuid
language sql stable security definer set search_path = '' as $$
  select conta_id from public.perfis where user_id = auth.uid()
$$;

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = '' as $$
  select papel from public.perfis where user_id = auth.uid()
$$;

create view public.estoque with (security_invoker = true) as
  select conta_id, categoria_id, valor_centavos, sum(delta)::integer as quantidade
  from public.movimentos
  group by conta_id, categoria_id, valor_centavos;

-- RLS
alter table public.contas enable row level security;
alter table public.categorias enable row level security;
alter table public.faixas enable row level security;
alter table public.perfis enable row level security;
alter table public.vendas enable row level security;
alter table public.venda_itens enable row level security;
alter table public.movimentos enable row level security;

create policy contas_ler on public.contas for select to authenticated
  using (id = (select public.minha_conta()));
create policy contas_editar on public.contas for update to authenticated
  using (id = (select public.minha_conta()) and (select public.meu_papel()) = 'coordenacao')
  with check (id = (select public.minha_conta()));

create policy categorias_ler on public.categorias for select to authenticated
  using (conta_id = (select public.minha_conta()));
create policy categorias_criar on public.categorias for insert to authenticated
  with check (conta_id = (select public.minha_conta()) and (select public.meu_papel()) = 'coordenacao');
create policy categorias_editar on public.categorias for update to authenticated
  using (conta_id = (select public.minha_conta()) and (select public.meu_papel()) = 'coordenacao')
  with check (conta_id = (select public.minha_conta()));

create policy faixas_ler on public.faixas for select to authenticated
  using (conta_id = (select public.minha_conta()));

create policy perfis_ler on public.perfis for select to authenticated
  using (user_id = (select auth.uid())
         or (conta_id = (select public.minha_conta()) and (select public.meu_papel()) = 'coordenacao'));

create policy vendas_ler on public.vendas for select to authenticated
  using (conta_id = (select public.minha_conta()));
create policy venda_itens_ler on public.venda_itens for select to authenticated
  using (exists (select 1 from public.vendas v where v.id = venda_id and v.conta_id = (select public.minha_conta())));
create policy movimentos_ler on public.movimentos for select to authenticated
  using (conta_id = (select public.minha_conta()));

-- Escritas de venda e estoque só por estas funções (atômicas e idempotentes)

-- p_itens: [{"categoria_id": uuid, "valor_centavos": int, "quantidade": int, "manual": bool}]
create or replace function public.registrar_venda(
  p_id uuid, p_itens jsonb, p_forma text, p_recebido integer default null, p_criado_em timestamptz default now()
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_conta uuid := public.minha_conta();
  v_total integer;
begin
  if v_conta is null then raise exception 'Usuário sem perfil'; end if;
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

-- p_itens: [{"categoria_id": uuid, "valor_centavos": int, "quantidade": int}]
create or replace function public.registrar_entrada(p_lote uuid, p_itens jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_conta uuid := public.minha_conta();
begin
  if v_conta is null then raise exception 'Usuário sem perfil'; end if;
  if exists (select 1 from public.movimentos where lote_id = p_lote) then return p_lote; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int)
    left join public.categorias c on c.id = i.categoria_id and c.conta_id = v_conta
    where c.id is null or i.valor_centavos <= 0 or i.quantidade <= 0
  ) then
    raise exception 'Item inválido na entrada';
  end if;
  insert into public.movimentos (lote_id, conta_id, categoria_id, valor_centavos, delta, tipo, user_id)
  select p_lote, v_conta, i.categoria_id, i.valor_centavos, i.quantidade, 'entrada', auth.uid()
  from jsonb_to_recordset(p_itens) as i(categoria_id uuid, valor_centavos int, quantidade int);
  return p_lote;
end $$;

-- Recontagem: define a quantidade real de uma categoria e valor
create or replace function public.ajustar_estoque(p_categoria uuid, p_valor integer, p_quantidade integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_conta uuid := public.minha_conta();
  v_atual integer;
begin
  if public.meu_papel() <> 'coordenacao' then raise exception 'Apenas a coordenação pode ajustar o estoque'; end if;
  if not exists (select 1 from public.categorias where id = p_categoria and conta_id = v_conta) then
    raise exception 'Categoria inválida';
  end if;
  if p_quantidade < 0 then raise exception 'Quantidade inválida'; end if;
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
  if public.meu_papel() <> 'coordenacao' then raise exception 'Apenas a coordenação pode cancelar vendas'; end if;
  update public.vendas set status = 'cancelada', cancelada_em = now(), cancelada_por = auth.uid()
    where id = p_venda and conta_id = v_conta and status = 'finalizada';
  if not found then raise exception 'Venda não encontrada ou já cancelada'; end if;
  insert into public.movimentos (lote_id, conta_id, categoria_id, valor_centavos, delta, tipo, venda_id, user_id)
  select gen_random_uuid(), v_conta, categoria_id, valor_centavos, quantidade, 'cancelamento', p_venda, auth.uid()
  from public.venda_itens where venda_id = p_venda;
end $$;

-- Equipe: a coordenação vê todos os usuários e define o papel de cada um
create or replace function public.listar_equipe()
returns table (user_id uuid, email text, nome text, papel text)
language plpgsql security definer set search_path = '' as $$
begin
  if public.meu_papel() <> 'coordenacao' then raise exception 'Apenas a coordenação'; end if;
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
  if public.meu_papel() <> 'coordenacao' then raise exception 'Apenas a coordenação'; end if;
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

-- O primeiro usuário criado vira coordenação da Escola
create or replace function public.primeiro_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.perfis) then
    insert into public.perfis (user_id, conta_id, papel, nome)
    select new.id, id, 'coordenacao', 'Coordenação' from public.contas where slug = 'escola';
  end if;
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.primeiro_usuario();

-- Permissões das funções
revoke execute on function public.minha_conta(), public.meu_papel(),
  public.registrar_venda(uuid, jsonb, text, integer, timestamptz), public.registrar_entrada(uuid, jsonb),
  public.ajustar_estoque(uuid, integer, integer), public.cancelar_venda(uuid),
  public.listar_equipe(), public.definir_perfil(uuid, text, text), public.primeiro_usuario()
  from public, anon;
grant execute on function public.minha_conta(), public.meu_papel(),
  public.registrar_venda(uuid, jsonb, text, integer, timestamptz), public.registrar_entrada(uuid, jsonb),
  public.ajustar_estoque(uuid, integer, integer), public.cancelar_venda(uuid),
  public.listar_equipe(), public.definir_perfil(uuid, text, text)
  to authenticated;

-- Dados iniciais
with escola as (
  insert into public.contas (nome, slug) values ('Escola', 'escola') returning id
), cats as (
  insert into public.categorias (conta_id, nome, codigo)
  select id, c.nome, c.codigo from escola,
    (values ('Roupas', 'ROUPA'), ('Sapatos', 'SAPATO'), ('Acessórios', 'ACESS')) as c(nome, codigo)
  returning 1
)
insert into public.faixas (conta_id, valor_centavos)
select id, v from escola, (values (300), (500), (1000), (1500), (2000)) as f(v);
