import * as assert from 'assert';
import * as vscode from 'vscode';
import * as sinon from 'sinon';
import { isLaravelWorkspace } from '../laravelDetector';

suite('LaravelDetector Tests', () => {
  let sandbox: sinon.SinonSandbox;

  setup(() => {
    sandbox = sinon.createSandbox();
  });

  teardown(() => {
    sandbox.restore();
  });

  test('isLaravelWorkspace() - should return true for Laravel project with artisan', async () => {
    const mockWorkspaceFolder = { uri: vscode.Uri.file('/test'), name: 'test' };
    sandbox.stub(vscode.workspace, 'workspaceFolders').value([mockWorkspaceFolder]);
    
    sandbox.stub(vscode.workspace, 'findFiles').resolves([vscode.Uri.file('/test/artisan')]);
    
    const result = await isLaravelWorkspace();
    assert.strictEqual(result, true);
  });

  test('isLaravelWorkspace() - should return true for Laravel project with composer.json containing laravel/framework', async () => {
    const mockWorkspaceFolder = { uri: vscode.Uri.file('/test'), name: 'test' };
    sandbox.stub(vscode.workspace, 'workspaceFolders').value([mockWorkspaceFolder]);
    
    sandbox.stub(vscode.workspace, 'findFiles')
      .withArgs(sinon.match.has('pattern', 'artisan')).resolves([])
      .withArgs(sinon.match.has('pattern', 'composer.json')).resolves([vscode.Uri.file('/test/composer.json')]);
    
    sandbox.stub(vscode.workspace, 'fs').value({
      readFile: sandbox.stub().resolves(Buffer.from('{"require": {"laravel/framework": "^10.0"}}'))
    });
    
    const result = await isLaravelWorkspace();
    assert.strictEqual(result, true);
  });

  test('isLaravelWorkspace() - should return false for non-Laravel project', async () => {
    const mockWorkspaceFolder = { uri: vscode.Uri.file('/test'), name: 'test' };
    sandbox.stub(vscode.workspace, 'workspaceFolders').value([mockWorkspaceFolder]);
    
    sandbox.stub(vscode.workspace, 'findFiles').resolves([]);
    
    const result = await isLaravelWorkspace();
    assert.strictEqual(result, false);
  });

  test('isLaravelWorkspace() - should return false if no workspace folders', async () => {
    sandbox.stub(vscode.workspace, 'workspaceFolders').value(undefined);
    
    const result = await isLaravelWorkspace();
    assert.strictEqual(result, false);
  });
});