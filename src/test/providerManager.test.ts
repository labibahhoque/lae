import assert from 'assert';
import * as vscode from 'vscode';
import * as sinon from 'sinon';
import { ProviderManager } from '../providerManager';
import { OpenAIProvider } from '../providers/openai';
import { ClaudeProvider } from '../providers/claude';
import { GeminiProvider } from '../providers/gemini';

suite('ProviderManager Tests', () => {
  let context: vscode.ExtensionContext;
  let pm: ProviderManager;
  let sandbox: sinon.SinonSandbox;

  setup(() => {
    sandbox = sinon.createSandbox();
    context = {
      subscriptions: [],
      workspaceState: {
        get: sandbox.stub(),
        update: sandbox.stub(),
      },
      globalState: {
        get: sandbox.stub(),
        update: sandbox.stub(),
      },
      extensionPath: '',
      extensionUri: vscode.Uri.file(''),
      environmentVariableCollection: {} as any,
      storagePath: '',
      globalStoragePath: '',
      logPath: '',
      extensionMode: vscode.ExtensionMode.Test,
      secrets: {} as any,
      asAbsolutePath: sandbox.stub(),
      storageUri: vscode.Uri.file(''),
      globalStorageUri: vscode.Uri.file(''),
      logUri: vscode.Uri.file(''),
      extension: {} as any,
      languageModelAccessInformation: {} as any,
    } as unknown as vscode.ExtensionContext;
    pm = new ProviderManager(context);
  });

  teardown(() => {
    sandbox.restore();
  });

  test('register() - should register a provider', () => {
    const provider = new OpenAIProvider('test-key');
    pm.register(provider);
    assert.strictEqual(pm.getAllProviders().length, 1);
    assert.strictEqual(pm.getAllProviders()[0], provider);
  });

  test('getConfiguredProviders() - should return providers with API keys', () => {
    const providerWithKey = new OpenAIProvider('test-key');
    const providerWithoutKey = new ClaudeProvider();
    pm.register(providerWithKey);
    pm.register(providerWithoutKey);
    
    const configured = pm.getConfiguredProviders();
    assert.strictEqual(configured.length, 1);
    assert.strictEqual(configured[0], providerWithKey);
  });

  test('getAllProviders() - should return all registered providers', () => {
    const provider1 = new OpenAIProvider();
    const provider2 = new ClaudeProvider();
    pm.register(provider1);
    pm.register(provider2);
    const all = pm.getAllProviders();
    assert.strictEqual(all.length, 2);
    assert(all.includes(provider1));
    assert(all.includes(provider2));
  });

  test('getDefaultProvider() - should return configured default provider', async () => {
    const provider1 = new OpenAIProvider('key1');
    const provider2 = new ClaudeProvider('key2');
    pm.register(provider1);
    pm.register(provider2);
    
    sandbox.stub(vscode.workspace, 'getConfiguration').returns({
      get: sandbox.stub().withArgs('defaultProvider').returns('claude')
    } as any);
    
    const defaultProvider = await pm.getDefaultProvider();
    assert.strictEqual(defaultProvider, provider2);
  });

  test('getDefaultProvider() - should return first provider if no default set', async () => {
    const provider1 = new OpenAIProvider('key1');
    pm.register(provider1);
    
    sandbox.stub(vscode.workspace, 'getConfiguration').returns({
      get: sandbox.stub().withArgs('defaultProvider').returns(undefined)
    } as any);
    
    const defaultProvider = await pm.getDefaultProvider();
    assert.strictEqual(defaultProvider, provider1);
  });

  test('selectProviderQuickPick() - should show quick pick and update config', async () => {
    const provider1 = new OpenAIProvider('key1');
    pm.register(provider1);
    
    const showQuickPickStub = sandbox.stub(vscode.window, 'showQuickPick').resolves({ label: 'OpenAI (GPT)', id: 'openai' } as any);
    const updateStub = sandbox.stub().resolves();
    sandbox.stub(vscode.workspace, 'getConfiguration').returns({
      update: updateStub
    } as any);
    
    const selected = await pm.selectProviderQuickPick();
    assert.strictEqual(selected, provider1);
    assert(showQuickPickStub.calledOnce);
    assert(updateStub.calledWith('defaultProvider', 'openai', vscode.ConfigurationTarget.Global));
  });

  test('selectProviderQuickPick() - should return undefined if cancelled', async () => {
    const provider1 = new OpenAIProvider('key1');
    pm.register(provider1);
    
    sandbox.stub(vscode.window, 'showQuickPick').resolves(undefined);
    
    const selected = await pm.selectProviderQuickPick();
    assert.strictEqual(selected, undefined);
  });
});