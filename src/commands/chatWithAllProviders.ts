import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";

export function registerChatWithAllProvidersCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.chatWithAllProviders",
    async () => {
      const question = await vscode.window.showInputBox({
        prompt: "Ask a question to all AI providers",
        placeHolder: "Enter your question..."
      });

      if (!question) {
        return;
      }

      const allProviders = pm.getAllProviders();
      const providers = allProviders.filter(provider => (provider as any).apiKey);
      if (providers.length === 0) {
        vscode.window.showErrorMessage("No AI providers with valid API keys configured. Please set API keys in VS Code settings.");
        return;
      }

      const responses: { provider: string; response: string; error?: string }[] = [];

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Querying all AI providers...",
          cancellable: false,
        },
        async (progress) => {
          for (const provider of providers) {
            try {
              const response = await provider.complete(`Please answer this question: ${question}`);
              responses.push({ provider: provider.name, response });
            } catch (err: any) {
              responses.push({ provider: provider.name, response: "", error: err.message });
            }
          }
        }
      );

      // Create a markdown document with all responses
      const content = `# AI Responses for: "${question}"\n\n${responses.map(r =>
        `## ${r.provider}\n\n${r.error ? `*Error: ${r.error}*` : r.response}\n\n---\n`
      ).join('\n')}`;

      const doc = await vscode.workspace.openTextDocument({
        content,
        language: "markdown",
      });
      await vscode.window.showTextDocument(doc);
    }
  );

  context.subscriptions.push(disposable);
}