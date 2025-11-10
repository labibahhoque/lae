import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";

export function registerAskSelectionCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.askSelection",
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage("No active editor");
        return;
      }

      const selection = editor.selection;
      const selectedText = editor.document.getText(selection);
      if (!selectedText) {
        vscode.window.showErrorMessage("No text selected");
        return;
      }

      const provider = await pm.getDefaultProvider();
      if (!provider) {
        vscode.window.showErrorMessage("No AI provider configured");
        return;
      }

      try {
        vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: "Asking AI...",
            cancellable: false,
          },
          async (progress) => {
            const response = await provider.complete(`Please explain or answer about the following code:\n\n${selectedText}`);
            const doc = await vscode.workspace.openTextDocument({
              content: `Question: Explain or answer about this code\n\nSelected Code:\n${selectedText}\n\nAI Response:\n${response}`,
              language: "markdown",
            });
            await vscode.window.showTextDocument(doc);
          }
        );
      } catch (err: any) {
        vscode.window.showErrorMessage("AI error: " + (err.message || String(err)));
      }
    }
  );

  context.subscriptions.push(disposable);
}