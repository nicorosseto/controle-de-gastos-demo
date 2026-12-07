# Controle de Gastos · Estudo de caso

## Problema

O controle mensal começou em Excel. A interface precisava manter duas
respostas visíveis ao mesmo tempo: quanto dinheiro sobrou após os pagamentos
já realizados e quanto deve sobrar quando todas as contas previstas forem
pagas. Também precisava tornar mais fácil cadastrar, conferir e consultar
os lançamentos no computador ou no celular.

## Decisão de produto e verificação

O Painel separa **Disponível agora**, **A pagar** e **Sobra prevista**.
Na demo, abra dezembro. Anote os
indicadores e alterne **Pendente** para **Pago** em **Internet residencial**.
O disponível e as pendências diminuem em R$ 120,00. A projeção mantém o valor
porque já considerava essa despesa. **Reiniciar demonstração** restaura os
dados iniciais. O teste automatizado verifica essas diferenças em centavos
e confere que a mudança ocorre no mês escolhido.

## Engenharia assistida por IA

A colaboração com assistentes ajudou a elaborar mockups, implementar
alternativas e preparar verificações. Na reorganização do Painel, o responsável
pelo projeto escolheu React-Grid-Layout para quadros com posição e tamanho
configuráveis. Para as linhas de tamanho fixo, escolheu SortableJS.
As setas permitem reordenar por teclado e por toque. A pessoa responsável
revisou a experiência e aprovou a entrega.

O Codex construiu e verificou a versão de portfólio. Em uma revisão
separada, o Claude Code relatou 12 achados. Na preparação para divulgação,
os pontos descritos no resumo da auditoria foram tratados assim:

| Ponto | Resposta |
| --- | --- |
| Código fora da demo | Remoção de telas e rotinas de importação sem uso. O simulador agora pertence ao código do aplicativo. |
| Cabeçalho móvel | Seletor do mês ocupa uma linha própria nas telas estreitas. Testes cobrem 360 e 412 px. |
| Galeria desatualizada | Quatro capturas regeneradas a partir do build. |
| Verificação | Testes de regras de domínio, RF05, cópia mensal e fluxos de navegação. O navegador verifica chamadas externas. |
| Documentação | Guia de instalação, arquitetura da demo e descrição das integrações simuladas. |
| Tamanho do pacote | A remoção do código reduziu o pacote principal de cerca de 516 kB para 473 kB, abaixo do aviso do build. |

A auditoria e a verificação das correções são etapas distintas. A tabela
registra os pontos recebidos no resumo, que não inclui a lista integral
dos 12 achados.

## Migração do Excel

A planilha original tinha um leiaute específico. O fluxo de migração
interpretava os lançamentos, sinalizava pendências e permitia revisar
situações e conferir os totais antes de gravar. A captura abaixo usa um
registro fictício e mostra duas decisões separadas: confirmar se a entrada
já foi recebida e escolher se ela deve entrar nos totais.

![Prévia fictícia com os botões Já recebi e Ainda vou receber e a caixa de inclusão nos totais](imagens/previa-excel-migracao.png)

## Dados e arquitetura da demonstração

React usa as mesmas regras de domínio do aplicativo. Um adaptador local
executa os lançamentos, grupos, cópia mensal e evolução sobre um simulador
de planilha. O acesso fictício e o armazenamento nesta sessão permitem
repetir o cenário e exportar os registros atuais em CSV. A migração é
apresentada como parte deste estudo de caso.

Veja os comandos de reprodução e a galeria no [README](../README.md).
