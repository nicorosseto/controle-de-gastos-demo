# Validação da primeira entrega

A versão foi preparada a partir de uma cópia do espelho de portfólio.
Os lançamentos, grupos, nomes, valores e capturas são fictícios.

## Mudanças verificadas

- Remoção dos 14 arquivos sem caminho de execução a partir da interface,
  dos endpoints fictícios de importação e diagnóstico e dos auxiliares
  usados apenas por esses fluxos. A exportação CSV continua disponível.
- O simulador de planilha agora fica em `src/portfolio/`. O código da
  aplicação dispensa imports de `tests/`.
- Seletor do mês com uma linha própria no cabeçalho móvel. A verificação
  cobriu espaço para o rótulo, setas e seleção de mês em 360 e 412 px.
- Quatro capturas do build atualizado, com desktop de 1440 px e perfil
  Pixel 7 do Chromium. Os PNGs da galeria têm somente os blocos de imagem.
- Testes de lançamentos, resumo, evolução, cópia mensal e cenários RF05,
  além de lint e CI. O teste no Chromium monitora requisições externas
  enquanto alterna situação, abre a evolução, baixa CSV e reinicia a demo.
- README e estudo de caso ampliados. A lista integral dos 12 achados da
  auditoria não acompanhou o resumo recebido.

## Saídas da execução em pasta limpa

| Comando | Resultado observado |
| --- | --- |
| `npm ci` | Instalação concluída, 270 pacotes. |
| `npm run lint` | Concluiu com código 0. |
| `npm test` | 1 teste de integração local e 27 testes de domínio passaram. |
| `npm run build` | Build concluído. JS principal de 472,83 kB e 148,40 kB em gzip, sem aviso de tamanho. |
| `npm run test:browser` | 3 testes passaram no Chromium, incluindo zero requisições externas nos fluxos testados. |

A instalação informou que a linha 9 do ESLint está fora de suporte.
Ela foi usada pela compatibilidade com o plugin JSX. A verificação dos
arquivos versionados não encontrou e-mails, endereços privados ou padrões
de credenciais pesquisados. No build, o aviso de licença gerado pelo Vite
inclui um endereço de autoria de uma dependência. O aviso foi preservado.

[Galeria no README](../README.md#veja-o-sistema-em-ação)
