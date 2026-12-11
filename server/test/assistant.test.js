import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAssistantReply, derivePreferenceUpdates, isVagueRequest, nextStage } from '../src/assistant.js';

test('vague requests are clarified before assumptions are made', () => {
  assert.equal(isVagueRequest('Can you help me?'), true);
  const reply = buildAssistantReply({
    message:'Can you help me?',
    profile:{adaptation_summary:'No explicit preferences have been learned yet.'},
    session:{session_number:1,stage:'clarify',goal:null}
  });
  assert.match(reply,/Before I assume/);
  assert.match(reply,/what outcome/i);
});

test('session 5 visibly applies remembered preferences', () => {
  const profile = {adaptation_summary:'I will use concise responses and hands-on practice.'};
  const reply = buildAssistantReply({
    message:'I want to prepare for Java interviews',
    profile,
    session:{session_number:5,stage:'clarify',goal:null}
  });
  assert.match(reply,/Session 5 memory/);
  assert.match(reply,/concise responses and hands-on practice/);
  assert.doesNotMatch(reply,/first session together/i);
});

test('feedback creates durable structured preferences', () => {
  const result = derivePreferenceUpdates('Please keep it concise and use hands-on practice with step-by-step check-ins.');
  assert.deepEqual(result.updates,{
    preferred_detail_level:'concise',
    learning_style:'hands-on practice with examples',
    working_style:'step-by-step with a check-in after each stage'
  });
  assert.equal(result.notes.length,3);
});

test('guidance advances through plan, practice and review stages', () => {
  assert.equal(nextStage('plan','I am ready to start'), 'practice');
  assert.equal(nextStage('practice','I finished the task'), 'review');
  assert.equal(nextStage('review','I want a new goal'), 'plan');
});
