import assert from "node:assert/strict";
import test from "node:test";
import { criarCircuitBreaker, ErroCircuitoAberto } from "../src/circuit-breaker.js";

function relogioFalso() {
  let tempo = 0;
  return { agora: () => tempo, avancar: (ms) => { tempo += ms; } };
}

const falha = () => { throw new Error("serviço fora do ar"); };
const sucesso = () => "resposta";

test("chamada com sucesso devolve o resultado e mantém o circuito fechado", async () => {
  const cb = criarCircuitBreaker();
  assert.equal(await cb.executar(sucesso), "resposta");
  assert.equal(cb.retrato().estado, "fechado");
});

test("abre depois do limiar de falhas seguidas", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 3 });
  for (let i = 0; i < 3; i++) await assert.rejects(cb.executar(falha));
  assert.equal(cb.retrato().estado, "aberto");
  assert.equal(cb.retrato().estatisticas.aberturas, 1);
});

test("sucesso no meio zera a contagem de falhas seguidas", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 3 });
  await assert.rejects(cb.executar(falha));
  await assert.rejects(cb.executar(falha));
  await cb.executar(sucesso);
  await assert.rejects(cb.executar(falha));
  await assert.rejects(cb.executar(falha));
  assert.equal(cb.retrato().estado, "fechado");
  assert.equal(cb.retrato().falhasSeguidas, 2);
});

test("aberto recusa sem chamar o serviço e informa quando tentar de novo", async () => {
  const relogio = relogioFalso();
  const cb = criarCircuitBreaker({ limiarFalhas: 1, tempoAbertoMs: 30_000, agora: relogio.agora });
  await assert.rejects(cb.executar(falha));
  relogio.avancar(10_000);
  let chamou = false;
  await assert.rejects(
    cb.executar(() => { chamou = true; }),
    (erro) => erro instanceof ErroCircuitoAberto && erro.tentarNovamenteEmMs === 20_000,
  );
  assert.equal(chamou, false);
  assert.equal(cb.retrato().estatisticas.recusadas, 1);
});

test("resposta alternativa é usada com o circuito aberto", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 1 });
  await assert.rejects(cb.executar(falha));
  assert.equal(await cb.executar(sucesso, "valor em cache"), "valor em cache");
  assert.equal(await cb.executar(sucesso, () => "calculado"), "calculado");
  assert.equal(cb.retrato().estatisticas.respostasAlternativas, 2);
});

test("depois do intervalo, a chamada de prova que acerta fecha o circuito", async () => {
  const relogio = relogioFalso();
  const cb = criarCircuitBreaker({ limiarFalhas: 2, tempoAbertoMs: 5_000, agora: relogio.agora });
  await assert.rejects(cb.executar(falha));
  await assert.rejects(cb.executar(falha));
  relogio.avancar(5_000);
  assert.equal(cb.retrato().estado, "meio-aberto");
  assert.equal(await cb.executar(sucesso), "resposta");
  assert.equal(cb.retrato().estado, "fechado");
  assert.equal(cb.retrato().falhasSeguidas, 0);
});

test("prova que falha reabre o circuito por outro intervalo inteiro", async () => {
  const relogio = relogioFalso();
  const cb = criarCircuitBreaker({ limiarFalhas: 1, tempoAbertoMs: 5_000, agora: relogio.agora });
  await assert.rejects(cb.executar(falha));
  relogio.avancar(5_000);
  await assert.rejects(cb.executar(falha));
  assert.equal(cb.retrato().estado, "aberto");
  assert.equal(cb.retrato().tentarNovamenteEmMs, 5_000);
  assert.equal(cb.retrato().estatisticas.aberturas, 2);
});

test("meio-aberto pode exigir mais de um sucesso para fechar", async () => {
  const relogio = relogioFalso();
  const cb = criarCircuitBreaker({
    limiarFalhas: 1, tempoAbertoMs: 1_000, sucessosParaFechar: 2, agora: relogio.agora,
  });
  await assert.rejects(cb.executar(falha));
  relogio.avancar(1_000);
  await cb.executar(sucesso);
  assert.equal(cb.retrato().estado, "meio-aberto");
  await cb.executar(sucesso);
  assert.equal(cb.retrato().estado, "fechado");
});

test("durante a prova, chamadas simultâneas são recusadas", async () => {
  const relogio = relogioFalso();
  const cb = criarCircuitBreaker({ limiarFalhas: 1, tempoAbertoMs: 1_000, agora: relogio.agora });
  await assert.rejects(cb.executar(falha));
  relogio.avancar(1_000);
  let liberar;
  const prova = cb.executar(() => new Promise((resolve) => { liberar = resolve; }));
  await assert.rejects(cb.executar(sucesso), ErroCircuitoAberto);
  liberar("voltou");
  assert.equal(await prova, "voltou");
  assert.equal(cb.retrato().estado, "fechado");
});

test("erro original do serviço é propagado, sem virar erro do circuito", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 5 });
  await assert.rejects(cb.executar(falha), /serviço fora do ar/);
});

test("estatísticas contam chamadas, sucessos, falhas e recusas", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 2 });
  await cb.executar(sucesso);
  await assert.rejects(cb.executar(falha));
  await assert.rejects(cb.executar(falha));
  await assert.rejects(cb.executar(sucesso), ErroCircuitoAberto);
  assert.deepEqual(cb.retrato().estatisticas, {
    chamadas: 4, sucessos: 1, falhas: 2, recusadas: 1, aberturas: 1, respostasAlternativas: 0,
  });
});

test("reiniciar volta ao estado fechado e zera as estatísticas", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 1 });
  await assert.rejects(cb.executar(falha));
  cb.reiniciar();
  assert.equal(cb.retrato().estado, "fechado");
  assert.equal(cb.retrato().estatisticas.chamadas, 0);
  assert.equal(await cb.executar(sucesso), "resposta");
});

test("configuração inválida é recusada na criação", () => {
  assert.throws(() => criarCircuitBreaker({ limiarFalhas: 0 }), TypeError);
  assert.throws(() => criarCircuitBreaker({ tempoAbertoMs: 0 }), TypeError);
  assert.throws(() => criarCircuitBreaker({ sucessosParaFechar: 0 }), TypeError);
});

test("função assíncrona que rejeita conta como falha", async () => {
  const cb = criarCircuitBreaker({ limiarFalhas: 1 });
  await assert.rejects(cb.executar(async () => { throw new Error("tempo limite"); }));
  assert.equal(cb.retrato().estado, "aberto");
});
