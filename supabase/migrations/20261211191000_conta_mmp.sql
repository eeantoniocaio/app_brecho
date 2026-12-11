-- Conta da escola passa a se chamar Antonio Caio; cria a conta do MMP (Movimento Mulheres Pretas).
update public.contas set nome = 'Antonio Caio' where slug = 'escola';
with mmp as (
  insert into public.contas (nome, slug) values ('MMP', 'mmp') returning id
), cats as (
  insert into public.categorias (conta_id, nome, codigo)
  select id, c.nome, c.codigo from mmp,
    (values ('Turbantes', 'TURBANTE'), ('Fuxicos', 'FUXICO'), ('Bordados', 'BORDADO'), ('Crochê', 'CROCHE')) as c(nome, codigo)
  returning 1
)
insert into public.faixas (conta_id, valor_centavos)
select id, v from mmp, (values (300), (500), (1000), (1500), (2000)) as f(v);
