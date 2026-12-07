import { startConversation, reply, buildSummary } from '/src/chatbot.mjs';

const byId = (id) => document.getElementById(id);
const messages = byId('messages');
const form = byId('message-form');
const input = byId('message-input');
const send = byId('send-button');
const back = byId('back-button');
const quickReplies = byId('quick-replies');
const confirmation = byId('restart-confirmation');
const summaryPanel = byId('summary-panel');
const status = byId('status-message');
const stages = ['name', 'company', 'need', 'timeline', 'contact', 'review'];
const labels = ['Seu nome', 'Sua empresa', 'Sua necessidade', 'Seu prazo', 'Contato opcional', 'Revisar respostas'];
const emptyLabels = { name: 'Ainda não informado', company: 'Ainda não informada', need: 'Ainda não informada', timeline: 'Ainda não informado', contact: 'Opcional' };
let conversation = startConversation();
let userMessages = 0;

function appendMessage(role, text) {
  const article = document.createElement('div');
  article.className = `message message--${role}`;
  const label = document.createElement('p');
  label.className = 'message-label';
  label.textContent = role === 'user' ? 'Você' : 'Facto';
  const content = document.createElement('p');
  content.className = 'message-content';
  content.textContent = text;
  article.append(label, content);
  messages.append(article);
}

function updateView() {
  const { state, complete } = conversation;
  const step = complete ? 6 : stages.indexOf(state.stage);
  byId('step-label').textContent = complete ? 'Atendimento concluído · resumo confirmado' : `Passo ${step + 1} de 6 · ${labels[step]}`;
  byId('conversation-progress').value = step;
  back.disabled = state.stage === 'name';
  byId('completion').hidden = !complete;
  if (state.stage === 'review') summaryPanel.open = true;
  for (const field of Object.keys(emptyLabels)) {
    const element = document.querySelector(`[data-field="${field}"]`);
    element.textContent = state.lead[field] || (field === 'contact' && (complete || state.stage === 'review') ? 'Não informado' : emptyLabels[field]);
    element.dataset.empty = String(!state.lead[field]);
  }
  quickReplies.replaceChildren();
  for (const text of conversation.quickReplies) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quick-reply';
    button.textContent = text;
    button.addEventListener('click', () => submitMessage(text));
    quickReplies.append(button);
  }
  requestAnimationFrame(() => { messages.scrollTop = messages.scrollHeight; });
}

function resetConversation() {
  conversation = startConversation();
  userMessages = 0;
  confirmation.hidden = true;
  messages.replaceChildren();
  input.value = '';
  syncInput();
  status.textContent = '';
  for (const text of conversation.messages) appendMessage('assistant', text);
  updateView();
  input.focus({ preventScroll: true });
}

function submitMessage(value) {
  const text = value.trim();
  if (!text) return;
  const command = text.replace(/\s+/gu, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,]+$/u, '');
  if (/^(recomecar|reiniciar|nova conversa)$/u.test(command)) {
    confirmation.hidden = userMessages === 0;
    if (userMessages === 0) resetConversation();
    else byId('confirm-restart').focus({ preventScroll: true });
    return;
  }
  conversation = reply(conversation.state, text);
  userMessages += 1;
  appendMessage('user', text);
  for (const message of conversation.messages) appendMessage('assistant', message);
  input.value = '';
  status.textContent = '';
  syncInput();
  updateView();
  input.focus({ preventScroll: true });
}

function syncInput() {
  send.disabled = input.value.trim().length === 0;
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
}

form.addEventListener('submit', (event) => { event.preventDefault(); submitMessage(input.value); });
input.addEventListener('input', syncInput);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submitMessage(input.value);
  }
});
back.addEventListener('click', () => submitMessage('voltar'));
byId('restart-button').addEventListener('click', () => submitMessage('Recomeçar'));
byId('confirm-restart').addEventListener('click', resetConversation);
byId('cancel-restart').addEventListener('click', () => { confirmation.hidden = true; input.focus({ preventScroll: true }); });
byId('download-button').addEventListener('click', () => {
  if (!conversation.complete) return;
  const summary = { ...buildSummary(conversation.state), exportedAt: new Date().toISOString() };
  const blob = new Blob([`${JSON.stringify(summary, null, 2)}\n`], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'resumo-facto.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = 'Download do resumo solicitado. Nenhum dado foi enviado.';
});

summaryPanel.open = window.matchMedia('(min-width: 881px)').matches;
byId('send-button').setAttribute('aria-label', 'Enviar mensagem');
for (const message of conversation.messages) appendMessage('assistant', message);
updateView();
