import * as vscode from 'vscode';
import { ProviderManager } from '../providerManager';
import { isLaravelWorkspace } from '../laravelDetector';

export function registerFixLaravelErrorCommand(context: vscode.ExtensionContext, pm: ProviderManager) {
  const disposable = vscode.commands.registerCommand('lae.fixLaravelError', async () => {
    if (!await isLaravelWorkspace()) {
      vscode.window.showErrorMessage('Not a Laravel workspace.');
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage('Open a file with the error.');
      return;
    }

    // Get diagnostics (errors/warnings) for the current file
    const diagnostics = vscode.languages.getDiagnostics(editor.document.uri);
    const errorDiagnostics = diagnostics.filter(d => d.severity === vscode.DiagnosticSeverity.Error);

    if (errorDiagnostics.length === 0) {
      vscode.window.showInformationMessage('No errors found in the current file.');
      return;
    }

    // Let user select which error to fix
    const errorPicks = errorDiagnostics.map((diagnostic, index) => ({
      label: `Line ${diagnostic.range.start.line + 1}: ${diagnostic.message}`,
      description: diagnostic.source ? `Source: ${diagnostic.source}` : '',
      detail: editor.document.lineAt(diagnostic.range.start.line).text.trim(),
      diagnostic,
      index
    }));

    const selectedError = await vscode.window.showQuickPick(errorPicks, {
      placeHolder: 'Select the error to fix',
      matchOnDescription: true
    });

    if (!selectedError) {
      return;
    }

    const diagnostic = selectedError.diagnostic;

    // Get code context around the error
    const startLine = Math.max(0, diagnostic.range.start.line - 3);
    const endLine = Math.min(editor.document.lineCount - 1, diagnostic.range.end.line + 3);
    const contextRange = new vscode.Range(startLine, 0, endLine, editor.document.lineAt(endLine).text.length);
    const contextCode = editor.document.getText(contextRange);

    // Get the specific error code if selection exists, otherwise use context
    const errorRange = diagnostic.range;
    const errorCode = editor.document.getText(errorRange) || contextCode;

    const providers = pm.getConfiguredProviders();
    if (providers.length === 0) {
      vscode.window.showErrorMessage('No AI providers with valid API keys configured. Please set API keys in VS Code settings.');
      return;
    }

    const fileExtension = editor.document.languageId;
    const prompt = `Fix this ${fileExtension.toUpperCase()} error in a Laravel project:

Error: ${diagnostic.message}
${diagnostic.source ? `Source: ${diagnostic.source}` : ''}

Code with error:
\`\`\`${fileExtension}
${errorCode}
\`\`\`

Full context (lines ${startLine + 1}-${endLine + 1}):
\`\`\`${fileExtension}
${contextCode}
\`\`\`

Please provide ONLY the corrected code for the error area. Do not include explanations, comments, or additional code. Just the fixed code that should replace the error.`;

    // Generate fixes from all providers
    const fixOptions: Array<{provider: string, code: string}> = [];
    const failedProviders: Array<{provider: string, error: string}> = [];

    for (const provider of providers) {
      try {
        console.log(`Generating fix with provider: ${provider.name}`);
        const result = await provider.complete(prompt, {
          model: 'gpt-4o-mini',
          maxTokens: 1000 // Limit tokens for focused fixes
        });

        // Clean the response - remove markdown code blocks and extra content
        let cleanCode = result.trim();
        cleanCode = cleanCode.replace(/^```[\w]*\n?/gm, '').replace(/```\s*$/gm, '').trim();

        if (cleanCode && cleanCode.length > 0) {
          fixOptions.push({
            provider: provider.name,
            code: cleanCode
          });
          console.log(`Provider ${provider.name} succeeded`);
        } else {
          failedProviders.push({
            provider: provider.name,
            error: 'Empty response'
          });
        }
      } catch (err: any) {
        const errorMsg = `Provider ${provider.name} failed: ${err.message}`;
        console.error(errorMsg);
        failedProviders.push({
          provider: provider.name,
          error: err.message
        });
      }
    }

    // Log summary
    console.log(`Fix generation summary: ${fixOptions.length} succeeded, ${failedProviders.length} failed`);
    if (failedProviders.length > 0) {
      console.log('Failed providers:', failedProviders);
    }

    if (fixOptions.length === 0) {
      const errorDetails = failedProviders.map(fp => `${fp.provider}: ${fp.error}`).join('\n');
      vscode.window.showErrorMessage(`All AI providers failed to generate fixes. Details:\n${errorDetails}`);
      return;
    }

    // Let user choose which fix to apply
    const picks = fixOptions.map((option, index) => ({
      label: option.provider,
      description: option.code.length > 100 ? option.code.substring(0, 100) + '...' : option.code,
      detail: `Fix generated by ${option.provider}`,
      index: index
    }));

    const selected = await vscode.window.showQuickPick(picks, {
      placeHolder: 'Choose which AI-generated fix to apply'
    });

    if (!selected) {
      return;
    }

    const chosenOption = fixOptions[selected.index];

    // Apply the fix to the exact error range
    const edit = new vscode.WorkspaceEdit();
    edit.replace(editor.document.uri, errorRange, chosenOption.code);
    await vscode.workspace.applyEdit(edit);

    // Save the document
    await editor.document.save();

    vscode.window.showInformationMessage(`Laravel error fixed (from ${chosenOption.provider}).`);

    // Optionally show the fix in a diff view
    const showDiff = await vscode.window.showInformationMessage(
      'Error fixed! Would you like to see the changes?',
      'Yes', 'No'
    );

    if (showDiff === 'Yes') {
      await vscode.commands.executeCommand('workbench.action.files.openFile', editor.document.uri);
    }
  });

  context.subscriptions.push(disposable);
}
