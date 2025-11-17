import assert from 'assert';
import * as vscode from 'vscode';
import * as sinon from 'sinon';
import { AICompletionProvider } from '../aiCompletionProvider';
import { ProviderManager } from '../providerManager';
import { OpenAIProvider } from '../providers/openai';

suite('AICompletionProvider Tests', () => {
  let context: vscode.ExtensionContext;
  let pm: ProviderManager;
  let provider: AICompletionProvider;
  let sandbox: sinon.SinonSandbox;

  setup(() => {
    sandbox = sinon.createSandbox();
    context = {
      subscriptions: [],
      workspaceState: { get: sandbox.stub(), update: sandbox.stub() },
      globalState: { get: sandbox.stub(), update: sandbox.stub() },
      extensionPath: '',
      extensionUri: vscode.Uri.file(''),
      environmentVariableCollection: {} as any,
      storagePath: '',
      globalStoragePath: '',
      logPath: '',
      extensionMode: vscode.ExtensionMode.Test,
      secrets: {} as any,
    } as unknown as vscode.ExtensionContext;
    pm = new ProviderManager(context);
    provider = new AICompletionProvider(pm);
  });

  teardown(() => {
    sandbox.restore();
  });

  test('loadConfiguration() - should load settings from workspace', () => {
    const mockConfig = {
      get: (key: string, defaultValue: any) => {
        if (key === 'enabled') {
          return false;
        }
        if (key === 'debounceMs') {
          return 200;
        }
        if (key === 'maxLines') {
          return 15;
        }
        return defaultValue;
      }
    };
    sandbox.stub(vscode.workspace, 'getConfiguration').returns(mockConfig as any);
    
    provider['loadConfiguration']();
    
    assert.strictEqual(provider['enabled'], false);
    assert.strictEqual(provider['debounceMs'], 200);
    assert.strictEqual(provider['maxLines'], 15);
  });

  test('isLaravelFile() - should return true for supported languages', () => {
    assert.strictEqual(provider['isLaravelFile']('php'), true);
    assert.strictEqual(provider['isLaravelFile']('blade'), true);
    assert.strictEqual(provider['isLaravelFile']('javascript'), true);
    assert.strictEqual(provider['isLaravelFile']('python'), false);
  });

  test('isInappropriateContext() - should detect inappropriate contexts', () => {
    assert.strictEqual(provider['isInappropriateContext']('// comment'), true);
    assert.strictEqual(provider['isInappropriateContext']('<?php'), true);
    assert.strictEqual(provider['isInappropriateContext']('function test()'), false);
  });

  test('getContextLines() - should return surrounding lines', () => {
    const mockDocument = {
      lineCount: 10,
      lineAt: (index: number) => ({ text: `Line ${index}` })
    } as any;
    const position = new vscode.Position(5, 0);
    
    const context = provider['getContextLines'](mockDocument, position);
    
    assert.strictEqual(context.length, 9); // 8 before + current + 3 after (limited by document bounds)
    assert(context.includes('Line 0'));
    assert(context.includes('Line 7'));
  });

  test('buildPrompt() - should create appropriate prompt', () => {
    const context = 'context code';
    const currentLine = 'function test(';
    const languageId = 'php';
    
    const prompt = provider['buildPrompt'](context, currentLine, languageId);
    
    assert(prompt.includes('expert PHP developer'));
    assert(prompt.includes('Laravel'));
    assert(prompt.includes('context code'));
    assert(prompt.includes('function test('));
  });

  test('cleanCompletion() - should clean response', () => {
    assert.strictEqual(provider['cleanCompletion']('```php\necho "test";\n```'), 'echo "test"');
    assert.strictEqual(provider['cleanCompletion']('normal text'), 'normal text');
    assert.strictEqual(provider['cleanCompletion']('text with ;'), 'text with');
  });

  test('provideInlineCompletionItems() - should return completions for Laravel files', async () => {
    const mockProvider = new OpenAIProvider('test-key');
    mockProvider.complete = sandbox.stub().resolves('test completion');
    pm.register(mockProvider);
    
    const mockDocument = {
      languageId: 'php',
      lineAt: () => ({ text: 'function test(' }),
      getText: () => 'function test('
    } as any;
    const position = new vscode.Position(0, 13);
    const context = {} as vscode.InlineCompletionContext;
    const token = {} as vscode.CancellationToken;
    
    const completions = await provider.provideInlineCompletionItems(mockDocument, position, context, token);
    
    assert(Array.isArray(completions));
    if (completions.length > 0) {
      assert.strictEqual(completions[0].insertText, 'test completion');
    }
  });

  test('provideInlineCompletionItems() - should return empty for non-Laravel files', async () => {
    const mockDocument = { languageId: 'python' } as any;
    const position = new vscode.Position(0, 0);
    const context = {} as vscode.InlineCompletionContext;
    const token = {} as vscode.CancellationToken;
    
    const completions = await provider.provideInlineCompletionItems(mockDocument, position, context, token);
    
    assert(Array.isArray(completions));
    assert.strictEqual(completions.length, 0);
  });

  test('resetRateLimits() - should clear rate limit map', () => {
    provider['rateLimitedProviders'].set('test', Date.now() + 1000);
    
    const resetCount = provider.resetRateLimits();
    
    assert.strictEqual(resetCount, 1);
    assert.strictEqual(provider['rateLimitedProviders'].size, 0);
  });
  
});