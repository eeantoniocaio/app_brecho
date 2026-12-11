# Brechó Escolar

App de celular (PWA) para o brechó da escola: etiquetas com QR Code por categoria e valor,
entrada no estoque, caixa com Pix e fechamento do dia. O plano completo está em
[docs/PLANO.md](docs/PLANO.md).

## Como funciona

- **Etiquetas:** escolha a categoria (Roupas, Sapatos, Acessórios…) e o valor (R$ 3, 5, 10, 15, 20)
  e imprima numa folha A4 adesiva de 65 etiquetas (38,1 x 21,2 mm). O QR leva conta, categoria e valor,
  por exemplo `BRC1:escola:ROUPA:1000`.
- **Entrada:** leia com a câmera as etiquetas já coladas nas peças. Cada leitura soma uma peça ao estoque.
- **Caixa:** leia as peças do cliente, escolha dinheiro, Pix ou cartão e, depois de conferir o pagamento,
  toque em **Compra finalizada**. Só então a venda é registrada e as peças saem do estoque.
- **Pix:** o app gera o QR Code Pix estático com o valor exato, usando a chave da conta logada. Sem taxa
  e sem intermediário. A confirmação do pagamento é sempre manual.
- **Estoque:** quantidades por categoria e valor. A coordenação corrige os números após uma recontagem.
- **Fechamento:** totais do período por forma de pagamento e por categoria, vendas lançadas na mão,
  cancelamentos e exportação para planilha (CSV).
- **Sem internet:** vendas e entradas ficam guardadas no celular e são enviadas quando a conexão volta.

## Papéis

| Papel | Pode usar |
| --- | --- |
| Caixa | Caixa, Estoque (só ver), Fechamento |
| Estoque | Entrada, Etiquetas, Estoque (só ver) |
| Coordenação | Tudo, mais recontagem, cancelar venda, Pix, categorias e equipe |

O app já separa os dados por **conta** (Escola, e no futuro a Associação), cada uma com seu caixa,
seu estoque e sua chave Pix.

## Primeiro acesso

1. No Supabase, em **Authentication > Users > Add user**, crie o usuário da coordenação com e-mail e
   senha (marque "Auto Confirm User"). **O primeiro usuário criado vira coordenação da Escola.**
2. Ainda no Supabase, em **Authentication > Sign In / Providers**, desligue "Allow new users to sign up",
   para que só a coordenação crie contas.
3. Entre no app com esse usuário, abra **Ajustes** e cadastre a chave Pix da escola.
4. Para cada aluno ou professor, crie o usuário no Supabase e escolha o papel em **Ajustes > Equipe**.

## Desenvolvimento

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm run build    # gera a versão de produção em dist/
```

- Banco: Supabase. O esquema está em `supabase/migrations/`.
- Publicação: GitHub Pages, pelo workflow `.github/workflows/publicar.yml`, a cada envio para `main`.
- A chave do Supabase no código é a chave pública ("publishable"). Quem protege os dados são as regras
  de acesso (RLS) e as funções do banco.
