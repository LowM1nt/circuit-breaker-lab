// Circuit breaker para integrações: quando o serviço chamado falha várias
// vezes seguidas, o circuito abre e as próximas chamadas são recusadas na
// hora, sem esperar o tempo limite de cada uma. Depois de um intervalo, uma
// única chamada de prova testa se o serviço voltou.

export class ErroCircuitoAberto extends Error {
  constructor(tentarNovamenteEmMs) {
    super("Circuito aberto: chamada recusada sem tocar o serviço.");
    this.name = "ErroCircuitoAberto";
    this.codigo = "CIRCUITO_ABERTO";
    this.tentarNovamenteEmMs = tentarNovamenteEmMs;
  }
}

export function criarCircuitBreaker(opcoes = {}) {
  const limiarFalhas = opcoes.limiarFalhas ?? 3;
  const tempoAbertoMs = opcoes.tempoAbertoMs ?? 30_000;
  const sucessosParaFechar = opcoes.sucessosParaFechar ?? 1;
  const agora = opcoes.agora ?? (() => Date.now());

  if (!Number.isInteger(limiarFalhas) || limiarFalhas < 1) {
    throw new TypeError("limiarFalhas precisa ser um inteiro a partir de 1.");
  }
  if (!(tempoAbertoMs > 0)) {
    throw new TypeError("tempoAbertoMs precisa ser maior que zero.");
  }
  if (!Number.isInteger(sucessosParaFechar) || sucessosParaFechar < 1) {
    throw new TypeError("sucessosParaFechar precisa ser um inteiro a partir de 1.");
  }

  let estado = "fechado"; // fechado | aberto | meio-aberto
  let falhasSeguidas = 0;
  let sucessosSeguidos = 0;
  let abertoEm = null;
  let provaEmAndamento = false;
  const estatisticas = {
    chamadas: 0,
    sucessos: 0,
    falhas: 0,
    recusadas: 0,
    aberturas: 0,
    respostasAlternativas: 0,
  };

  function abrir() {
    estado = "aberto";
    abertoEm = agora();
    sucessosSeguidos = 0;
    estatisticas.aberturas += 1;
  }

  function fechar() {
    estado = "fechado";
    falhasSeguidas = 0;
    sucessosSeguidos = 0;
    abertoEm = null;
  }

  // Transição preguiçosa: aberto vira meio-aberto quando o intervalo passa,
  // sem depender de temporizador.
  function atualizarEstado() {
    if (estado === "aberto" && agora() - abertoEm >= tempoAbertoMs) {
      estado = "meio-aberto";
      sucessosSeguidos = 0;
    }
    return estado;
  }

  function tentarNovamenteEmMs() {
    if (estado !== "aberto") return 0;
    return Math.max(0, tempoAbertoMs - (agora() - abertoEm));
  }

  async function executar(funcao, alternativa) {
    atualizarEstado();
    estatisticas.chamadas += 1;

    if (estado === "aberto" || (estado === "meio-aberto" && provaEmAndamento)) {
      estatisticas.recusadas += 1;
      if (alternativa !== undefined) {
        estatisticas.respostasAlternativas += 1;
        return typeof alternativa === "function" ? alternativa() : alternativa;
      }
      throw new ErroCircuitoAberto(tentarNovamenteEmMs());
    }

    const ehProva = estado === "meio-aberto";
    if (ehProva) provaEmAndamento = true;
    try {
      const resultado = await funcao();
      estatisticas.sucessos += 1;
      if (ehProva) {
        sucessosSeguidos += 1;
        if (sucessosSeguidos >= sucessosParaFechar) fechar();
      } else {
        falhasSeguidas = 0;
      }
      return resultado;
    } catch (erro) {
      estatisticas.falhas += 1;
      if (ehProva) {
        abrir();
      } else {
        falhasSeguidas += 1;
        if (falhasSeguidas >= limiarFalhas) abrir();
      }
      throw erro;
    } finally {
      if (ehProva) provaEmAndamento = false;
    }
  }

  function retrato() {
    atualizarEstado();
    return {
      estado,
      falhasSeguidas,
      sucessosSeguidos,
      tentarNovamenteEmMs: tentarNovamenteEmMs(),
      estatisticas: { ...estatisticas },
    };
  }

  function reiniciar() {
    fechar();
    provaEmAndamento = false;
    for (const chave of Object.keys(estatisticas)) estatisticas[chave] = 0;
  }

  return { executar, retrato, reiniciar };
}
