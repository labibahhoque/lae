import * as vscode from "vscode";
import { ProviderManager } from "./providerManager";
import { OpenAIProvider } from "./providers/openai";
import { ClaudeProvider } from "./providers/claude";
import { GeminiProvider } from "./providers/gemini";
import { registerGenerateControllerCommand } from "./commands/generateController";
import { registerGenerateModelCommand } from "./commands/generateModel";
import { registerExplainCodeCommand } from "./commands/explainLaravelCode";
import { registerConvertToResourceControllerCommand } from "./commands/convertToResourceController";
import { registerGenerateApiResourceCommand } from "./commands/generateApiResource";
import { registerWriteValidationRulesCommand } from "./commands/writeValidationRules";
import { registerFixLaravelErrorCommand } from "./commands/fixLaravelError";
import { registerSelectProviderCommand } from "./commands/selectProvider";
import { registerAskSelectionCommand } from "./commands/askSelection";
import { LaravelSidebarProvider } from "./laravelSidebar";
import { registerInsertAICode } from './commands/insertAICode';
import { registerChatWithAllProvidersCommand } from './commands/chatWithAllProviders';
import { registerAICompletionProvider } from './aiCompletionProvider';
import { registerGenerateViewCommand } from "./commands/generateView";
import { registerTestProvidersCommand } from './commands/testProviders';
import { registerGenerateTestsCommand } from './commands/generateTests';
export async function activate(context: vscode.ExtensionContext) {
  const pm = new ProviderManager(context);

  // Register AI provider FIRST
  const cfg = vscode.workspace.getConfiguration("lae.providers");
  const openaiKey =
    cfg.get<string>("openai.apiKey") || process.env.OPENAI_API_KEY;
  pm.register(new OpenAIProvider(openaiKey));

  const claudeKey = cfg.get<string>("claude.apiKey");
  pm.register(new ClaudeProvider(claudeKey));

  const geminiKey = cfg.get<string>("gemini.apiKey");
  pm.register(new GeminiProvider(geminiKey));

  // Register commands
  registerGenerateControllerCommand(context, pm);
  registerGenerateModelCommand(context, pm);
  registerExplainCodeCommand(context, pm);
  registerConvertToResourceControllerCommand(context, pm);
  registerGenerateApiResourceCommand(context, pm);
  registerWriteValidationRulesCommand(context, pm);
  registerFixLaravelErrorCommand(context, pm);
  registerSelectProviderCommand(context, pm);
  registerAskSelectionCommand(context, pm);
  registerInsertAICode(context, pm);
  registerChatWithAllProvidersCommand(context, pm);
  // Register AI completion provider
  const aiProvider = registerAICompletionProvider(context, pm);

  // Register command to show completions in quick pick
  const showCompletionsCommand = vscode.commands.registerCommand('lae.showCompletionOptions', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showInformationMessage('No active editor');
      return;
    }

    const completions = await aiProvider.getCompletionsForQuickPick(editor.document, editor.selection.active);

    if (completions.length === 0) {
      vscode.window.showInformationMessage('No AI completions available');
      return;
    }

    const selected = await vscode.window.showQuickPick(completions, {
      placeHolder: 'Select AI completion to insert'
    });

    if (selected) {
      const edit = new vscode.WorkspaceEdit();
      edit.insert(editor.document.uri, editor.selection.active, selected);
      await vscode.workspace.applyEdit(edit);
    }
  });

  context.subscriptions.push(showCompletionsCommand);

  registerGenerateViewCommand(context, pm);
  registerTestProvidersCommand(context, pm);
  registerGenerateTestsCommand(context, pm);

  // Register webview sidebar LAST
  const sidebarProvider = new LaravelSidebarProvider(context, pm);
  const sidebarDisposable = vscode.window.registerWebviewViewProvider(
    LaravelSidebarProvider.viewType,
    sidebarProvider
  );
  
  context.subscriptions.push(sidebarDisposable);
}

export function deactivate() {}