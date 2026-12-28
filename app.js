// Mesma lógica de src/circuit-breaker.js, adaptada para o navegador:
// limiar de 3 falhas seguidas e intervalo aberto de 8 segundos.
const LIMIAR = 3;
const TEMPO_ABERTO_MS = 8_000;

let estado = "fechado";
let falhasSeguidas = 0;
let abertoEm = 0;
let servicoNoAr = true;
const estatisticas = { chamadas: 0, sucessos: 0, falhas: 0, recusadas: 0, aberturas: 0 };

const elementoEstado = document.getElementById("estado");
const elementoServico = document.getElementById("servico");
const elementoLog = document.getElementById("log");
const elementoResumo = document.getElementById("resumo");
const botaoAlternar = document.getElementById("alternar");

function atualizarEstado() {
  if (estado === "aberto" && Date.now() - abertoEm >= TEMPO_ABERTO_MS) {
    estado = "meio-aberto";
  }
}

function desenhar() {
  atualizarEstado();
  const classes = { fechado: "baixa", aberto: "alta", "meio-aberto": "media" };
  elementoEstado.className = `selo ${classes[estado]}`;
  const restante = estado === "aberto"
    ? `, prova em ${Math.ceil((TEMPO_ABERTO_MS - (Date.now() - abertoEm)) / 1000)} segundos`
    : "";
  elementoEstado.innerHTML = `<span class="ponto"></span> ${estado}${restante}`;
  elementoServico.className = `selo ${servicoNoAr ? "baixa" : "alta"}`;
  elementoServico.innerHTML = `<span class="ponto"></span> ${servicoNoAr ? "no ar" : "fora do ar"}`;
  botaoAlternar.textContent = servicoNoAr ? "Derrubar o serviço" : "Restaurar o serviço";
  elementoResumo.innerHTML =
    `Chamadas: <strong>${estatisticas.chamadas}</strong> · sucessos: <strong>${estatisticas.sucessos}</strong> · ` +
    `falhas: <strong>${estatisticas.falhas}</strong> · recusadas sem tocar o serviço: <strong>${estatisticas.recusadas}</strong> · ` +
    `aberturas: <strong>${estatisticas.aberturas}</strong>`;
}

function registrar(texto, tipo) {
  const linha = document.createElement("div");
  linha.className = `linha-log ${tipo}`;
  linha.innerHTML = `<span class="ponto"></span> ${texto}`;
  elementoLog.prepend(linha);
}

function abrir() {
  estado = "aberto";
  abertoEm = Date.now();
  estatisticas.aberturas += 1;
}

document.getElementById("chamar").addEventListener("click", () => {
  atualizarEstado();
  estatisticas.chamadas += 1;

  if (estado === "aberto") {
    estatisticas.recusadas += 1;
    registrar("Recusada na hora, sem tocar o serviço. Resposta alternativa: último preço conhecido.", "bloqueada");
    desenhar();
    return;
  }

  const ehProva = estado === "meio-aberto";
  if (servicoNoAr) {
    estatisticas.sucessos += 1;
    falhasSeguidas = 0;
    if (ehProva) {
      estado = "fechado";
      registrar("Chamada de prova acertou. Circuito fechado e chamadas liberadas.", "ok");
    } else {
      registrar("Chamada concluída com sucesso. Contagem de falhas zerada.", "ok");
    }
  } else {
    estatisticas.falhas += 1;
    if (ehProva) {
      abrir();
      registrar("Chamada de prova falhou. Circuito aberto por outro intervalo inteiro.", "bloqueada");
    } else {
      falhasSeguidas += 1;
      if (falhasSeguidas >= LIMIAR) {
        abrir();
        registrar(`Falha ${falhasSeguidas} de ${LIMIAR}. Circuito aberto: as próximas chamadas serão recusadas na hora.`, "bloqueada");
      } else {
        registrar(`Falha ${falhasSeguidas} de ${LIMIAR}. O circuito continua fechado.`, "bloqueada");
      }
    }
  }
  desenhar();
});

botaoAlternar.addEventListener("click", () => {
  servicoNoAr = !servicoNoAr;
  desenhar();
});

document.getElementById("reiniciar").addEventListener("click", () => {
  estado = "fechado";
  falhasSeguidas = 0;
  servicoNoAr = true;
  for (const chave of Object.keys(estatisticas)) estatisticas[chave] = 0;
  elementoLog.innerHTML = "";
  desenhar();
});

setInterval(desenhar, 500);
desenhar();
