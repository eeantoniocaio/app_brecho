# Plano do app do Brechó Escolar

Versão resumida. O documento completo, com tabelas e comentários da equipe, está em
https://claude.ai/artifact/EAK3DMQLER5ThGUA8Bawjf

## Decisões tomadas

- **QR por categoria e valor:** cada combinação tem um código próprio (ex.: `ROUPA-10`, `SAPATO-15`),
  impresso quantas vezes for preciso. Estoque e vendas são contados por categoria e faixa.
- **Faixas:** R$ 3, 5, 10, 15 e 20.
- **Entrada pelo QR:** ler a etiqueta colada soma a peça ao estoque; ler na venda tira do estoque.
- **Finalização manual:** sem gateway de pagamento, quem vende confere o pagamento e toca em
  "Compra finalizada". Só então o estoque é abatido.
- **Pix estático:** gerado no próprio app (BR Code), com o valor da compra, sem custo.
- **Contas separadas:** Escola e, no futuro, a Associação de mulheres pretas artesãs. Cada conta tem
  seu caixa, seu estoque e sua chave Pix. O dinheiro cai direto em quem vendeu.

## MVP (esta versão)

- Etiquetas em folha A4 adesiva (65 por folha)
- Entrada no estoque pela câmera
- Caixa: leitura, carrinho, lançamento manual, dinheiro com troco, Pix, cartão
- Estoque por categoria e valor, com recontagem pela coordenação
- Fechamento por período, por forma de pagamento e por categoria, exportação CSV
- Funciona sem internet e envia depois
- Login por pessoa com papéis (coordenação, caixa, estoque)

## Fase 2

- Relatórios com gráficos: o que a comunidade mais compra, sazonalidade, peças paradas
- Conta da Associação com etiquetas de preço livre
- Promoções e trocas
- Registro de quem vendeu em cada venda nos relatórios

## Decisões pendentes

- Chave Pix e conta (escola ou APM) que recebe
- Quantos celulares vendem ao mesmo tempo
- Professor responsável e escala dos alunos
- Para a Associação: conta única ou por artesã, e se haverá percentual para o brechó
