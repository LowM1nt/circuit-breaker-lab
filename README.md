# Laboratório de Circuit Breaker

Projeto pessoal de estudo sobre o padrão circuit breaker em integrações: quando o serviço chamado falha várias vezes seguidas, as próximas chamadas são recusadas na hora em vez de cada uma esperar o próprio tempo limite. Depois de um intervalo, uma única chamada de prova testa se o serviço voltou.

Demonstração interativa: https://lowm1nt.github.io/circuit-breaker-lab/

## O que o projeto faz

- Três estados: fechado (chamadas passam e as falhas seguidas são contadas), aberto (chamadas recusadas sem tocar o serviço) e meio-aberto (uma chamada de prova decide o próximo estado).
- Limiar de falhas seguidas configurável; um sucesso no estado fechado zera a contagem.
- Intervalo aberto configurável, com transição preguiçosa para meio-aberto, sem depender de temporizador.
- Chamada de prova única: enquanto ela está em andamento, chamadas simultâneas são recusadas.
- Meio-aberto pode exigir mais de um sucesso seguido para fechar o circuito.
- Resposta alternativa opcional com o circuito aberto, como o último valor conhecido em cache.
- Erro de recusa próprio (`ErroCircuitoAberto`) informando em quanto tempo vale tentar de novo, sem esconder o erro original do serviço quando a chamada realmente acontece.
- Estatísticas de chamadas, sucessos, falhas, recusas, aberturas e respostas alternativas.
- Relógio injetável, o que torna os testes determinísticos sem esperar tempo real.

## Como rodar

Requer Node.js 18 ou mais recente. Não há dependências.

```bash
npm test
npm run exemplo
```

O exemplo derruba um serviço fictício de consulta de preço, abre o circuito após três falhas, usa a resposta alternativa nas chamadas seguintes e fecha o circuito com a chamada de prova depois que o serviço volta.

Para abrir a demonstração localmente, sirva a pasta `web/` com qualquer servidor de arquivos estáticos, por exemplo `npx serve web`.

## Estrutura

- `src/circuit-breaker.js`: lógica pura do circuito, sem dependência de interface.
- `tests/circuit-breaker.test.js`: 14 testes com o runner nativo do Node.
- `examples/uso.js`: exemplo executável de ponta a ponta.
- `web/`: demonstração interativa publicada no GitHub Pages, no padrão visual Releasy com destaque rosa.

## O que foi aprendido

- Recusar rápido protege os dois lados: quem chama não acumula espera e o serviço em falha não recebe ainda mais carga enquanto tenta se recuperar.
- A chamada de prova precisa ser única. Sem essa trava, o fim do intervalo vira uma rajada de chamadas simultâneas contra um serviço que acabou de voltar.
- Separar o erro de recusa do erro original importa para quem chama decidir: recusa pede espera ou resposta alternativa, enquanto o erro do serviço pode pedir outra tratativa.
- O relógio injetável permitiu testar abertura, prova e reabertura sem esperar os 30 segundos reais do intervalo padrão.

## Limites

É um laboratório de estudo, não uma biblioteca pronta para produção. Não há janela deslizante por taxa de falhas, chamadas lentas não contam como falha, o estado vive apenas na memória do processo e não é compartilhado entre instâncias.
