const COSTS = [
  ['aluguel', 'Aluguel'], ['luz', 'Luz'], ['agua', 'Água'], ['materialLimpeza', 'Material de limpeza'],
  ['iptu', 'IPTU'], ['internet', 'Internet'], ['contador', 'Contador'], ['alarme', 'Alarme'],
];

// Taxas padrão do servidor (MP_FEE_*_PERCENT). O valor final cobrado vem da API.
const FEE_PERCENT = { pix: 0.99, card: 4.98 };

const brl = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

/** Espelha CalculadoraService.Calcular da API: min(saldo, 15% da arrecadação), no mínimo 150. */
function calcular(values) {
  const arrecadacao = num(values.arrecadacao);
  const reserva = arrecadacao * 0.2;
  const despesas = COSTS.reduce((s, [k]) => s + num(values[k]), 0);
  const saldo = arrecadacao - despesas - reserva;
  const teto = arrecadacao * 0.15;
  return {
    arrecadacao,
    despesas: round2(despesas),
    reserva: round2(reserva),
    saldo: round2(saldo),
    repasse: round2(Math.max(Math.min(saldo, teto), 150)),
    noMinimo: saldo < 150 || teto < 150,
  };
}

const bruto = (liquido, taxa) => Math.ceil((liquido / (1 - taxa / 100)) * 100) / 100;
