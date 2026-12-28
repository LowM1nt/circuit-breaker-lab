import { criarCircuitBreaker } from "../src/circuit-breaker.js";

let tempo = 0;
const circuito = criarCircuitBreaker({
  limiarFalhas: 3,
  tempoAbertoMs: 30_000,
  agora: () => tempo,
});

let servicoNoAr = false;
const consultarPreco = () => {
  if (!servicoNoAr) throw new Error("tempo limite ao consultar o preço");
  return "R$ 42,00";
};

for (let tentativa = 1; tentativa <= 5; tentativa++) {
  try {
    const preco = await circuito.executar(consultarPreco, "R$ 40,00 (último preço conhecido)");
    console.log(`Tentativa ${tentativa}: ${preco} | estado: ${circuito.retrato().estado}`);
  } catch (erro) {
    console.log(`Tentativa ${tentativa}: falhou (${erro.message}) | estado: ${circuito.retrato().estado}`);
  }
}

console.log("O serviço voltou. Avançando o relógio em 30 segundos para a chamada de prova.");
tempo += 30_000;
servicoNoAr = true;
const preco = await circuito.executar(consultarPreco);
console.log(`Chamada de prova: ${preco} | estado: ${circuito.retrato().estado}`);
console.log("Estatísticas:", circuito.retrato().estatisticas);
