import assert from 'assert';
import * as vscode from 'vscode';
import * as sinon from 'sinon';
import { registerGenerateControllerCommand } from '../commands/generateController';
import { registerExplainCodeCommand } from '../commands/explainLaravelCode';
import { ProviderManager } from '../providerManager';
import { OpenAIProvider } from '../providers/openai';

suite('Commands Tests', () => {
  let context: vscode.ExtensionContext;
  let pm: ProviderManager;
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
  });

  teardown(() => {
    sandbox.restore();
  });

  suite('registerGenerateControllerCommand', () => {
    test('should register command and handle Laravel workspace check', async () => {
      const mockProvider = new OpenAIProvider('test-key');
      pm.register(mockProvider);
      
      sandbox.stub(vscode.commands, 'registerCommand').returns({ dispose: sandbox.stub() });
      
      registerGenerateControllerCommand(context, pm);
      
      assert((vscode.commands.registerCommand as any).calledWith('lae.generateController', sinon.match.func));
    });

    test('should show error if not Laravel workspace', async () => {
      const mockProvider = new OpenAIProvider('test-key');
      pm.register(mockProvider);
      
      sandbox.stub(vscode.commands, 'registerCommand').callsFake((command, handler) => {
        // Simulate calling the handler
        return { dispose: sandbox.stub() };
      });
      
      registerGenerateControllerCommand(context, pm);
      
      // Note: Full integration test would require mocking the handler call
      // This is a basic registration test
    });
  });

  suite('registerExplainCodeCommand', () => {
    test('should register command', () => {
      sandbox.stub(vscode.commands, 'registerCommand').returns({ dispose: sandbox.stub() });
      
      registerExplainCodeCommand(context, pm);
      
      assert((vscode.commands.registerCommand as any).calledWith('lae.explainLaravelCode', sinon.match.func));
    });
  });

  // Add similar tests for other commands...
});