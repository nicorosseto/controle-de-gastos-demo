# Controle de Gastos · Réplica de portfólio

[![CI](https://github.com/nicorosseto/controle-de-gastos-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/nicorosseto/controle-de-gastos-demo/actions/workflows/ci.yml)

O **Controle de Gastos** é um aplicativo web de finanças pessoais para
registrar receitas e despesas, acompanhar contas a pagar e comparar o
orçamento entre meses. Ele nasceu de um controle feito no Excel para
facilitar o uso no computador e no celular e responder três perguntas:
**quanto tenho disponível agora, quanto falta pagar e quanto deve sobrar
no fim do mês?**

Este portfólio reproduz a interface e as regras do aplicativo com dados
fictícios. O login, a planilha e as gravações são simulados no navegador.

[Rodar localmente](#rodar-localmente) · [Ler o estudo de caso](docs/estudo-de-caso.md)

**Projeto de [@nicorosseto](https://github.com/nicorosseto).**

![Painel no computador com os três indicadores e os quadros de recebimentos, contas e gastos extras](docs/imagens/painel-desktop.png)

## Veja o sistema em ação

**Painel no celular.** Os quadros podem ser abertos separadamente para consultar as contas do mês.

<img src="docs/imagens/painel-celular.png" alt="Painel móvel com os indicadores e o quadro Contas do mês aberto" width="320">

**Formulário de lançamento.** A edição reúne valor, categoria, situação e datas da despesa.

![Formulário de edição da conta fictícia Internet residencial](docs/imagens/formulario.png)

**Evolução mensal.** O gráfico compara receitas recebidas, gastos totais e saldo projetado.

![Gráfico de evolução mensal e detalhamento de gastos por categoria](docs/imagens/evolucao-mensal.png)

## Experimentar

1. A demonstração abre no Painel de dezembro. Use **Pendente** na linha
   **Internet residencial** para alternar o pagamento. Para testar a tela de
   entrada fictícia, use **Sair** no cabeçalho.
2. Experimente adicionar ou editar lançamentos, mudar categoria e ícone,
   filtrar contas, reorganizar quadros e linhas, copiar mês, revisar
   parcelas, gerenciar grupos e consultar **Evolução mensal**.
3. Use **Baixar CSV** para exportar os lançamentos fictícios ou
   **Reiniciar demonstração** para restaurar os dados de partida.

A escrita fictícia fica na sessão deste navegador. A opção **Lembrar este
aparelho** simula a persistência de sessão. OAuth real, Firestore entre processos e
sincronização entre aparelhos exigem serviços externos e permanecem fora
desta réplica de dados fictícios.

## Rodar localmente

1. Instale o [Node.js 24](https://nodejs.org/en/download). Abra um terminal
   e execute `node --version` para conferir se a versão começa com `v24`.
2. Na página do repositório, clique em **Code → Download ZIP** e extraia
   o arquivo. Abra um terminal na pasta extraída que contém o `package.json`.
3. Execute os comandos abaixo, um de cada vez.

   ```sh
   npm ci
   npm run dev -- --host 127.0.0.1
   ```

4. Abra no navegador o endereço exibido no terminal. No **Painel do mês**,
   abra **Contas do mês** se estiver recolhido. Na conta **Internet
   residencial**, clique em **Pendente** e confira se aparece **Pago**.
   Use **Reiniciar demonstração** e confirme para voltar aos dados iniciais.
5. Para parar o app, pressione **Ctrl+C** no terminal.

O app local usa dados fictícios e dispensa contas e configuração no Google,
no Firestore e no Render. Para verificar o projeto no terminal, execute
`npm test` e `npm run build`. O build gera os arquivos em `dist/`.

## Tecnologias e arquitetura

- React e CSS para a interface, com Vite para desenvolvimento e build.
- React-Grid-Layout para os quadros e SortableJS para ordenar as linhas.
- ESLint, Node Test Runner, Vitest e Playwright para validar a entrega.

```mermaid
flowchart LR
  A["Interface React"] --> B["API fictícia no navegador"]
  B --> C["Regras de lançamentos e totais"]
  C --> D["Simulador de planilha"]
  D --> E["Dados fictícios na sessão"]
```

A API da demo executa no navegador. Login, acesso à planilha e gravação
são simulados. Os cálculos, as validações e a interação com os
lançamentos podem ser experimentados no painel. O CI instala as
dependências, roda o lint, os testes e o build, e verifica no
Chromium que os fluxos testados dispensam requisições externas.

## Licença

O código próprio do espelho está sob a [licença MIT](LICENSE). Os ícones
derivados de Noto Emoji seguem sua [licença Apache 2.0](public/conta-icones/LICENSE)
e mantêm o [aviso de atribuição](public/conta-icones/NOTICE). As dependências
mantêm suas licenças. O build gera o arquivo de avisos das bibliotecas
empacotadas em `dist/.vite/license.md`.
