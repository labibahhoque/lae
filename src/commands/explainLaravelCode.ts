import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";

export function registerExplainCodeCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.explainLaravelCode",
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage(
          "Open a file and select some code to explain."
        );
        return;
      }
      const selection =
        editor.document.getText(editor.selection) || editor.document.getText();

      const provider = await pm.getDefaultProvider();
      if (!provider) {
        vscode.window.showErrorMessage("No AI provider configured.");
        return;
      }

      const prompt = `Explain the following Laravel/PHP code in detail, line by line, including what each method does and why it might be used. If there are security or performance considerations, mention them.\n\nCode:\n\n${selection}`;

      try {
        const result = await provider.complete(prompt, {
          model: "gpt-4o-mini",
        });

        // Show result in a new read-only document
        const doc = await vscode.workspace.openTextDocument({
          content: result,
          language: "markdown",
        });
        await vscode.window.showTextDocument(doc, { preview: false });
      } catch (err: any) {
        vscode.window.showErrorMessage(
          "AI error: " + (err.message || String(err))
        );
      }
    }
  );

  context.subscriptions.push(disposable);
}
