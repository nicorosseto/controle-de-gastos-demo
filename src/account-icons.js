export const accountIconGroups = {
  "Casa e contas": {
    casa: "Casa", energia: "Energia", agua: "Água", gas: "Gás",
    internet: "Internet", telefone: "Telefone",
  },
  "Alimentação e compras": {
    mercado: "Supermercado", refeicao: "Restaurante e delivery", compras: "Compras", vestuario: "Vestuário",
  },
  "Transporte": { transporte: "Transporte", combustivel: "Combustível", carro: "Carro e manutenção" },
  "Saúde e dia a dia": {
    saude: "Saúde", farmacia: "Farmácia", educacao: "Educação",
    lazer: "Lazer", assinaturas: "Assinaturas", pets: "Pets",
  },
  "Finanças": {
    cartao: "Cartão", emprestimo: "Empréstimo", renda: "Renda", carteira: "Carteira",
    seguro: "Seguros", impostos: "Impostos e taxas", investimentos: "Investimentos",
  },
};

export const accountIcons = Object.assign({}, ...Object.values(accountIconGroups));

function storageKey(subject, id) {
  return `controle-gastos:icone:${JSON.stringify([subject, id])}`;
}

export function readAccountIcon(subject, id) {
  if (!subject || !id) return "";
  try {
    const stored = localStorage.getItem(storageKey(subject, id));
    return Object.hasOwn(accountIcons, stored) ? stored : "";
  } catch {
    return "";
  }
}

export function saveAccountIcon(subject, id, value) {
  if (!subject) return;
  try {
    const key = storageKey(subject, id);
    if (Object.hasOwn(accountIcons, value)) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage can be disabled. Keep the current session preference in memory.
  }
}

const suggestions = [
  ["energia", /\b(energia|luz|eletricidade)\b/],
  ["agua", /\b(agua|esgoto|saneamento)\b/],
  ["gas", /\b(gas|botijao)\b/],
  ["internet", /\b(internet|wifi|banda larga|fibra)\b/],
  ["telefone", /\b(telefone|celular|telefonia)\b/],
  ["mercado", /\b(mercado|supermercado|feira|hortifruti)\b/],
  ["refeicao", /\b(restaurante|delivery|ifood|almoco|jantar)\b/],
  ["combustivel", /\b(combustivel|gasolina|etanol|diesel)\b/],
  ["carro", /\b(mecanico|oficina|estacionamento|pedagio)\b/],
  ["transporte", /\b(transporte|onibus|metro|uber|taxi)\b/],
  ["farmacia", /\b(farmacia|remedio|medicamento)\b/],
  ["saude", /\b(saude|medico|dentista|consulta|hospital)\b/],
  ["educacao", /\b(educacao|escola|faculdade|curso|material escolar)\b/],
  ["vestuario", /\b(vestuario|roupa|roupas|calcados)\b/],
  ["assinaturas", /\b(assinatura|streaming|netflix|spotify)\b/],
  ["lazer", /\b(lazer|cinema|teatro|show|passeio)\b/],
  ["pets", /\b(pet|pets|veterinario|racao)\b/],
  ["seguro", /\b(seguro|seguros)\b/],
  ["impostos", /\b(imposto|impostos|iptu|ipva|taxa|taxas)\b/],
  ["investimentos", /\b(investimento|investimentos|tesouro direto|cdb)\b/],
  ["emprestimo", /\b(emprestimo|financiamento)\b/],
  ["casa", /\b(casa|moradia|aluguel|condominio)\b/],
  ["cartao", /\b(cartao|fatura)\b/],
  ["compras", /\bcompras\b/],
];

export function suggestAccountIcon(item) {
  const normalize = (value) => (value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const description = normalize(item.description);
  const category = normalize(item.category ?? "");
  return suggestions.find(([, pattern]) => pattern.test(description))?.[0]
    ?? suggestions.find(([, pattern]) => pattern.test(category))?.[0]
    ?? (["salario", "reserva"].includes(item.type) ? "renda" : "carteira");
}
