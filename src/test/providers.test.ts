import assert from 'assert';
import * as sinon from 'sinon';
import { OpenAIProvider } from '../providers/openai';
import { ClaudeProvider } from '../providers/claude';
import { GeminiProvider } from '../providers/gemini';

suite('AI Providers Tests', () => {
  let sandbox: sinon.SinonSandbox;

  setup(() => {
    sandbox = sinon.createSandbox();
  });

  teardown(() => {
    sandbox.restore();
  });

  suite('OpenAIProvider', () => {
    test('complete() - should call OpenAI API and return response', async () => {
      const provider = new OpenAIProvider('test-key');
      const mockResponse = { choices: [{ message: { content: 'Test response' } }] };
      
      global.fetch = sandbox.stub().resolves({
        ok: true,
        json: sandbox.stub().resolves(mockResponse)
      } as any);
      
      const result = await provider.complete('Test prompt');
      assert.strictEqual(result, 'Test response');
      assert((global.fetch as any).calledOnce);
    });

    test('complete() - should throw error if API key not set', async () => {
      const provider = new OpenAIProvider();
      await assert.rejects(() => provider.complete('Test prompt'), /OpenAI API key not set/);
    });

    test('complete() - should handle API error', async () => {
      const provider = new OpenAIProvider('test-key');
      
      global.fetch = sandbox.stub().resolves({
        ok: false,
        status: 400,
        statusText: 'Bad Request'
      } as any);
      
      await assert.rejects(() => provider.complete('Test prompt'), /OpenAI API error/);
    });
  });

  suite('ClaudeProvider', () => {
    test('complete() - should call Claude API and return response', async () => {
      const provider = new ClaudeProvider('test-key');
      const mockResponse = { content: [{ text: 'Test response' }] };
      
      global.fetch = sandbox.stub().resolves({
        ok: true,
        json: sandbox.stub().resolves(mockResponse)
      } as any);
      
      const result = await provider.complete('Test prompt');
      assert.strictEqual(result, 'Test response');
      assert((global.fetch as any).calledOnce);
    });

    test('complete() - should try multiple models on failure', async () => {
      const provider = new ClaudeProvider('test-key');
      
      global.fetch = sandbox.stub()
        .onFirstCall().resolves({ ok: false, text: sandbox.stub().resolves('Error') })
        .onSecondCall().resolves({
          ok: true,
          json: sandbox.stub().resolves({ content: [{ text: 'Success' }] })
        });
      
      const result = await provider.complete('Test prompt');
      assert.strictEqual(result, 'Success');
      assert((global.fetch as any).calledTwice);
    });

    test('complete() - should throw error if all models fail', async () => {
      const provider = new ClaudeProvider('test-key');
      
      global.fetch = sandbox.stub().resolves({
        ok: false,
        text: sandbox.stub().resolves('Error')
      });
      
      await assert.rejects(() => provider.complete('Test prompt'), /All Claude models failed|Claude API error/);
    });
  });

  suite('GeminiProvider', () => {
    test('complete() - should call Gemini API and return response', async () => {
      const provider = new GeminiProvider('test-key');
      const mockResponse = { candidates: [{ content: { parts: [{ text: 'Test response' }] } }] };
      
      global.fetch = sandbox.stub().resolves({
        ok: true,
        json: sandbox.stub().resolves(mockResponse)
      } as any);
      
      const result = await provider.complete('Test prompt');
      assert.strictEqual(result, 'Test response');
      assert((global.fetch as any).calledOnce);
    });

    test('complete() - should handle API error', async () => {
      const provider = new GeminiProvider('test-key');
      
      global.fetch = sandbox.stub().resolves({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: sandbox.stub().resolves('Error details')
      } as any);
      
      await assert.rejects(() => provider.complete('Test prompt'), /Gemini API error/);
    });
  });
});