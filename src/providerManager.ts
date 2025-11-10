import * as vscode from "vscode";
import { AIProvider } from "./providers/provider";
import { OpenAIProvider } from "./providers/openai";
import { ClaudeProvider } from "./providers/claude";
import { GeminiProvider } from "./providers/gemini";

export class ProviderManager {
  providers: Map<string, AIProvider> = new Map();
  ctx: vscode.ExtensionContext;
  constructor(ctx: vscode.ExtensionContext) {
    this.ctx = ctx;
  }

  register(p: AIProvider) {
    this.providers.set(p.id, p);
  }

  getConfiguredProviders(): AIProvider[] {
    return Array.from(this.providers.values()).filter(provider => !!(provider as any).apiKey);
  }

  getAllProviders(): AIProvider[] {
    return Array.from(this.providers.values());
  }

  async getDefaultProvider(): Promise<AIProvider | undefined> {
    const cfg = vscode.workspace.getConfiguration("lae");
    const id = cfg.get<string>("defaultProvider");
    if (id && this.providers.has(id)) {
      return this.providers.get(id);
    }
    return this.providers.values().next().value;
  }

  async selectProviderQuickPick(): Promise<AIProvider | undefined> {
    const picks = Array.from(this.providers.values()).map((p) => ({
      label: p.name,
      id: p.id,
    }));
    const picked = await vscode.window.showQuickPick(picks, {
      placeHolder: "Select AI provider",
    });
    if (!picked) {
      return;
    }
    const p = this.providers.get(picked.id);
    await vscode.workspace
      .getConfiguration("lae")
      .update("defaultProvider", picked.id, vscode.ConfigurationTarget.Global);
    return p;
  }
}
