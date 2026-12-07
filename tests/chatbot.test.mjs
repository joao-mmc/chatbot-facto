import test from 'node:test';
import assert from 'node:assert/strict';
import { startConversation, reply, buildSummary } from '../src/chatbot.mjs';

const answers = ['João Marcos', 'Empresa de exemplo', 'Organizar o atendimento dos nossos leads', 'Neste mês'];
function reachContact() {
  return answers.reduce((conversation, input) => reply(conversation.state, input), startConversation());
}

test('complete conversation validates contact, offers review, and exports confirmed lead', () => {
  const contact = reachContact();
  assert.equal(contact.state.stage, 'contact');
  const review = reply(contact.state, '11 98888-7777');
  assert.equal(review.state.stage, 'review');
  assert.equal(review.state.lead.contact, '+55 (11) 98888-7777');
  assert.deepEqual(review.quickReplies, ['Confirmar resumo', 'Corrigir contato']);
  assert.equal(buildSummary(review.state).confirmed, false);
  const complete = reply(review.state, 'Confirmar resumo');
  assert.equal(complete.complete, true);
  assert.equal(buildSummary(complete.state).confirmed, true);
  assert.equal(buildSummary(complete.state).lead.need, answers[2]);
  assert.match(buildSummary(complete.state).notice, /Nenhuma informação foi enviada/);
});

test('optional contact can be skipped without blocking completion', () => {
  const review = reply(reachContact().state, 'Pular contato');
  assert.equal(review.state.stage, 'review');
  assert.equal(review.state.lead.contact, '');
  assert.equal(reply(review.state, 'Confirmar resumo').complete, true);
});

test('email and country-prefixed WhatsApp are accepted; invalid contacts remain editable', () => {
  const state = reachContact().state;
  for (const invalid of ['abc', 'a@b', '123', '11 88888-7777', '+1 212 555 0100']) {
    assert.equal(reply(state, invalid).state.stage, 'contact', invalid);
  }
  assert.equal(reply(state, 'CONTATO@EXEMPLO.COM').state.lead.contact, 'contato@exemplo.com');
  assert.equal(reply(state, '+55 (11) 98888-7777').state.stage, 'review');
  assert.equal(reply(state, '(11) 3333-4444').state.stage, 'review');
});

test('empty, numeric, long, and short required answers do not advance', () => {
  const initial = startConversation();
  for (const invalid of ['', '   ', '12345', 'A', 'a'.repeat(81)]) {
    assert.equal(reply(initial.state, invalid).state.stage, 'name');
  }
  const company = reply(initial.state, 'Maria').state;
  assert.equal(reply(company, 'a'.repeat(121)).state.stage, 'company');
  const need = reply(company, 'Pessoa física').state;
  assert.equal(reply(need, 'oi').state.stage, 'need');
  assert.equal(reply(need, 'a'.repeat(1001)).state.stage, 'need');
  assert.equal(reply(need, null).state.stage, 'need');
});

test('FAQ interruptions explain limits without consuming the current answer', () => {
  const state = reachContact().state;
  for (const input of ['Como funciona?', 'Quanto custa?', 'Quero falar com um humano']) {
    const answer = reply(state, input);
    assert.deepEqual(answer.state, state);
    assert.equal(answer.messages.length, 2);
    assert.match(answer.messages[1], /contato é opcional/);
  }
  assert.match(reply(state, 'Quero falar com um humano').messages[0], /não tem atendimento humano conectado/);
});

test('back clears the answer being revisited and all downstream fields', () => {
  const review = reply(reachContact().state, 'pessoa@exemplo.com');
  const contact = reply(review.state, 'voltar');
  assert.equal(contact.state.stage, 'contact');
  assert.equal(contact.state.lead.contact, '');
  const timeline = reply(contact.state, 'voltar');
  assert.equal(timeline.state.stage, 'timeline');
  assert.equal(timeline.state.lead.timeline, '');
  assert.equal(timeline.state.lead.need, answers[2]);
  assert.equal(reply(startConversation().state, 'voltar').state.stage, 'name');
});

test('contact correction and reset have explicit, reliable behavior', () => {
  const review = reply(reachContact().state, 'pessoa@exemplo.com');
  const correction = reply(review.state, 'Corrigir contato');
  assert.equal(correction.state.stage, 'contact');
  assert.equal(correction.state.lead.contact, '');
  assert.deepEqual(reply(review.state, 'Recomeçar'), startConversation());
  const complete = reply(review.state, 'Confirmar resumo');
  assert.equal(reply(complete.state, 'mudar algo').state.stage, 'complete');
  assert.equal(reply(complete.state, 'voltar').state.stage, 'review');
});

test('engine does not mutate input state, exported summary, or shared quick replies', () => {
  const initial = startConversation();
  Object.freeze(initial.state.lead);
  Object.freeze(initial.state);
  const next = reply(initial.state, 'Maria Silva');
  assert.equal(initial.state.lead.name, '');
  assert.equal(next.state.lead.name, 'Maria Silva');
  const summary = buildSummary(next.state);
  summary.lead.name = 'Alterado';
  assert.equal(next.state.lead.name, 'Maria Silva');
  initial.quickReplies.push('Alterado');
  assert.deepEqual(startConversation().quickReplies, ['Como funciona?']);
});

test('malformed, oversized, or inconsistent state safely restarts', () => {
  const initial = startConversation().state;
  const badStates = [
    null, undefined, {}, { ...initial, version: 9 }, { ...initial, stage: 'admin' },
    { ...initial, lead: [] }, { ...initial, lead: { ...initial.lead, name: 123 } },
    { ...initial, stage: 'complete' },
    { ...initial, lead: { ...initial.lead, need: 'a'.repeat(1001) } },
    { ...initial, lead: { ...initial.lead, company: 'injected downstream data' } },
  ];
  for (const state of badStates) {
    assert.equal(reply(state, 'teste').state.stage, 'name');
    assert.deepEqual(buildSummary(state).lead, initial.lead);
  }
});
