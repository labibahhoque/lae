import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";

export function registerSelectProviderCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.selectProvider",
    async () => {
      await pm.selectProviderQuickPick();
    }
  );

  context.subscriptions.push(disposable);
}