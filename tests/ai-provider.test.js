const test = require('node:test');
const assert = require('node:assert/strict');
const { neuralAnswer } = require('../search-engine/ai-provider');

test('ai-provider: returns null without endpoint/key', async () => {
  const oldEndpoint = process.env.MIX_AI_ENDPOINT;
  const oldKey = process.env.MIX_AI_KEY;
  delete process.env.MIX_AI_ENDPOINT;
  delete process.env.MIX_AI_KEY;
  assert.equal(await neuralAnswer('query', [{ title: 't', url: 'https://a.example', description: 'd' }]), null);
  if (oldEndpoint !== undefined) process.env.MIX_AI_ENDPOINT = oldEndpoint;
  if (oldKey !== undefined) process.env.MIX_AI_KEY = oldKey;
});

test('ai-provider: returns null without sources', async () => {
  process.env.MIX_AI_ENDPOINT = 'http://127.0.0.1:1';
  process.env.MIX_AI_KEY = 'test';
  assert.equal(await neuralAnswer('query', []), null);
  delete process.env.MIX_AI_ENDPOINT;
  delete process.env.MIX_AI_KEY;
});
