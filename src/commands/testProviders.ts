import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";

export function registerTestProvidersCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.testProviders",
    async () => {
      const allProviders = pm.getAllProviders();
      const providers = allProviders.filter(provider => (provider as any).apiKey);

      if (providers.length === 0) {
        vscode.window.showErrorMessage("No AI providers with valid API keys configured.");
        return;
      }

      const results: Array<{provider: string, status: string, details: string}> = [];

      for (const provider of providers) {
        try {
          console.log(`Testing provider: ${provider.name}`);
          const testPrompt = "Say 'Hello World' in exactly 2 words.";
          const startTime = Date.now();
          const response = await provider.complete(testPrompt);
          const duration = Date.now() - startTime;

          console.log(`Provider ${provider.name} test succeeded in ${duration}ms`);
          results.push({
            provider: provider.name,
            status: "✅ Working",
            details: `Response: "${response.trim()}" (${duration}ms)`
          });
        } catch (err: any) {
          console.error(`Provider ${provider.name} test failed:`, err);
          results.push({
            provider: provider.name,
            status: "❌ Failed",
            details: `Error: ${err.message}`
          });
        }
      }

      // Show results
      const resultText = results.map(r =>
        `${r.provider}: ${r.status}\n  ${r.details}`
      ).join('\n\n');

      const doc = await vscode.workspace.openTextDocument({
        content: `# AI Provider Test Results\n\n${resultText}`,
        language: "markdown",
      });
      await vscode.window.showTextDocument(doc);

      vscode.window.showInformationMessage(`Tested ${providers.length} providers. Check the opened document for details.`);
    }
  );

  context.subscriptions.push(disposable);
}