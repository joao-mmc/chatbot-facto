/** Guided SDR conversation. Pure functions: no network, persistence, or AI API. */
const STAGES = ['name', 'company', 'need', 'timeline', 'contact', 'review', 'complete'];
const FIELDS = ['name', 'company', 'need', 'timeline', 'contact'];
const LIMITS = { name: 80, company: 120, need: 1000, timeline: 120, contact: 254 };
const PROMPTS = {
  name: 'Olá! Sou o assistente de demonstração da Facto. Vou organizar sua necessidade em um resumo. Como você se chama?',
  company: 'Qual é o nome da sua empresa? Se não tiver uma, pode responder “Pessoa física”.',
  need: 'O que você gostaria de resolver? Conte um pouco sobre sua necessidade.',
  timeline: 'Para quando você precisa de uma solução?',
  contact: 'Quer incluir um e-mail ou WhatsApp no resumo? Esse contato é opcional e não será enviado a ninguém.',
  review: 'Tudo anotado. Revise os dados no resumo. Podemos confirmar ou corrigir seu contato.',
  complete: 'Resumo confirmado! Você pode baixar uma cópia ou começar uma nova conversa. Esta demonstração não envia dados à equipe da Facto.',
};
const QUICK_REPLIES = {
  name: ['Como funciona?'],
  company: ['Pessoa física'],
  need: [],
  timeline: ['O quanto antes', 'Neste mês', 'Nos próximos 3 meses', 'Estou pesquisando'],
  contact: ['Pular contato'],
  review: ['Confirmar resumo', 'Corrigir contato'],
  complete: ['Recomeçar'],
};
const clean = (value) => value.trim().replace(/\s+/gu, ' ');
const normalized = (value) => clean(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,]+$/u, '');

function validName(value) {
  return value.length >= 2 && value.length <= LIMITS.name && /^[\p{L}\p{M} .’'-]+$/u.test(value) && /\p{L}{2}/u.test(value);
}

function normalizeContact(value) {
  if (value.length > LIMITS.contact) return null;
  if (/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(value)) return value.toLowerCase();
  if (!/^[+\d\s().-]+$/u.test(value)) return null;
  let digits = value.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  if (!/^[1-9]\d[2-9]\d{7,8}$/.test(digits)) return null;
  if (digits.length === 11 && digits[2] !== '9') return null;
  const number = digits.slice(2);
  return `+55 (${digits.slice(0, 2)}) ${number.slice(0, -4)}-${number.slice(-4)}`;
}

function emptyState() {
  return { version: 1, stage: 'name', lead: Object.fromEntries(FIELDS.map((field) => [field, ''])) };
}

function result(state, messages = [PROMPTS[state.stage]]) {
  return { state, messages, quickReplies: [...QUICK_REPLIES[state.stage]], complete: state.stage === 'complete' };
}

/** Reject malformed or inconsistent snapshots rather than trusting client state. */
function copyState(candidate) {
  if (!candidate || typeof candidate !== 'object' || candidate.version !== 1 || !STAGES.includes(candidate.stage)) return null;
  const lead = candidate.lead;
  if (!lead || typeof lead !== 'object' || Array.isArray(lead)) return null;
  for (const field of FIELDS) {
    if (!Object.hasOwn(lead, field) || typeof lead[field] !== 'string' || lead[field].length > LIMITS[field]) return null;
  }
  const stageIndex = STAGES.indexOf(candidate.stage);
  if (stageIndex > 0 && !validName(lead.name)) return null;
  if (stageIndex > 1 && clean(lead.company).length < 2) return null;
  if (stageIndex > 2 && clean(lead.need).length < 5) return null;
  if (stageIndex > 3 && clean(lead.timeline).length < 2) return null;
  if (lead.contact && normalizeContact(lead.contact) === null) return null;
  if (stageIndex < FIELDS.length && FIELDS.slice(stageIndex).some((field) => lead[field] !== '')) return null;
  return { version: 1, stage: candidate.stage, lead: Object.fromEntries(FIELDS.map((field) => [field, lead[field]])) };
}

export function startConversation() {
  return result(emptyState());
}

function faq(input) {
  if (/^(como funciona|o que voce faz|o que e isso|ajuda|help)$/.test(input)) {
    return 'Este chatbot é uma demonstração guiada, sem inteligência artificial. Ele pergunta seu nome, empresa, necessidade, prazo e um contato opcional. Os dados ficam apenas nesta aba e podem ser baixados em um resumo.';
  }
  if (/^(preco|precos|valor|valores|quanto custa|qual (e )?o (preco|valor)|quanto (e|custa) o servico)$/.test(input)) {
    return 'Não há tabela de preços configurada nesta demonstração. Posso organizar sua necessidade em um resumo para uma conversa comercial posterior.';
  }
  if (/^(humano|atendente|falar com (um )?(humano|atendente)|quero falar com (um )?(humano|atendente))$/.test(input)) {
    return 'Esta demonstração ainda não tem atendimento humano conectado. Posso preparar um resumo para você compartilhar pelo canal de sua preferência.';
  }
  return null;
}

/** Returns a new snapshot and assistant messages without mutating the input. */
export function reply(candidate, input) {
  const state = copyState(candidate);
  if (!state) return result(emptyState(), ['A conversa foi reiniciada porque os dados anteriores não eram válidos.', PROMPTS.name]);
  if (typeof input !== 'string' || input.length > 1000) {
    return result(state, ['Envie uma mensagem de até 1.000 caracteres.', PROMPTS[state.stage]]);
  }
  const value = clean(input);
  if (!value) return result(state, ['Digite uma resposta para continuar.', PROMPTS[state.stage]]);
  const command = normalized(value);
  if (/^(recomecar|reiniciar|nova conversa)$/.test(command)) return startConversation();
  if (command === 'voltar') {
    const index = STAGES.indexOf(state.stage);
    const previousIndex = state.stage === 'complete' ? 5 : Math.max(0, index - 1);
    state.stage = STAGES[previousIndex];
    for (const field of FIELDS.slice(previousIndex)) state.lead[field] = '';
    return result(state);
  }
  const answer = faq(command);
  if (answer) return result(state, [answer, PROMPTS[state.stage]]);

  if (state.stage === 'complete') return result(state, ['Seu resumo já está confirmado. Para alterar os dados, digite “voltar” ou “recomeçar”.']);
  if (state.stage === 'review') {
    if (command === 'corrigir contato') {
      state.lead.contact = '';
      state.stage = 'contact';
      return result(state);
    }
    if (command === 'confirmar resumo') {
      state.stage = 'complete';
      return result(state);
    }
    return result(state, ['Escolha “Confirmar resumo” ou “Corrigir contato”. Você também pode digitar “voltar” para revisar o contato ou “recomeçar”.']);
  }

  let stored = value;
  let error = null;
  if (state.stage === 'name' && !validName(value)) error = 'Informe um nome com letras, entre 2 e 80 caracteres.';
  if (state.stage === 'company' && (value.length < 2 || value.length > LIMITS.company)) error = 'Informe a empresa com 2 a 120 caracteres, ou responda “Pessoa física”.';
  if (state.stage === 'need' && value.length < 5) error = 'Conte um pouco mais sobre o que precisa, usando pelo menos 5 caracteres.';
  if (state.stage === 'timeline' && (value.length < 2 || value.length > LIMITS.timeline)) error = 'Informe um prazo com 2 a 120 caracteres, ou escolha uma das opções.';
  if (state.stage === 'contact') {
    stored = command === 'pular contato' ? '' : normalizeContact(value);
    if (stored === null) error = 'Informe um e-mail válido ou telefone brasileiro com DDD (por exemplo, 11 99999-9999). Você também pode escolher “Pular contato”.';
  }
  if (error) return result(state, [error]);
  state.lead[state.stage] = stored;
  state.stage = STAGES[STAGES.indexOf(state.stage) + 1];
  return result(state);
}

/** A snapshot for local export; never transmits data or implies a handoff. */
export function buildSummary(candidate) {
  const state = copyState(candidate) ?? emptyState();
  return {
    source: 'chatbot-facto-demo',
    version: 1,
    confirmed: state.stage === 'complete',
    lead: { ...state.lead },
    notice: 'Demonstração local. Nenhuma informação foi enviada à Facto ou a terceiros.',
  };
}
