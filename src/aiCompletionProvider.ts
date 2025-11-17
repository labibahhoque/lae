import * as vscode from "vscode";
import { ProviderManager } from "./providerManager";

export class AICompletionProvider implements vscode.InlineCompletionItemProvider {
  private lastTriggerTime = 0;
  private debounceMs: number = 150;
  private maxLines: number = 10;
  private enabled: boolean = true;
  private rateLimitedProviders: Map<string, number> = new Map(); // provider name -> timestamp when rate limit expires

  constructor(private pm: ProviderManager) {
    this.loadConfiguration();
    
    // Watch for configuration changes
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('lae.inlineCompletions')) {
        this.loadConfiguration();
      }
    });
  }

  private loadConfiguration() {
    const config = vscode.workspace.getConfiguration('lae.inlineCompletions');
    this.enabled = config.get('enabled', true);
    this.debounceMs = config.get('debounceMs', 150);
    this.maxLines = config.get('maxLines', 10);
  }

  // Clean up expired rate limits periodically
  private cleanupRateLimits() {
    const now = Date.now();
    for (const [providerName, expiry] of this.rateLimitedProviders.entries()) {
      if (expiry <= now) {
        this.rateLimitedProviders.delete(providerName);
        console.log(`LAE: Removed expired rate limit for ${providerName}`);
      }
    }
  }

  // Public method to reset all rate limits (for debugging)
  public resetRateLimits(): number {
    const count = this.rateLimitedProviders.size;
    this.rateLimitedProviders.clear();
    return count;
  }

  async provideInlineCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
    context: vscode.InlineCompletionContext,
    token: vscode.CancellationToken
  ): Promise<vscode.InlineCompletionItem[] | vscode.InlineCompletionList> {
    console.log('LAE: Inline completion triggered for', document.languageId, 'at position', position.line, position.character);

    // Clean up expired rate limits
    this.cleanupRateLimits();

    // Check if inline completions are enabled
    if (!this.enabled) {
      console.log('LAE: Inline completions are disabled');
      return [];
    }

    // Only provide completions for Laravel-related files
    if (!this.isLaravelFile(document.languageId)) {
      console.log('LAE: Not a Laravel file:', document.languageId);
      return [];
    }

    // Debounce to avoid too many requests while typing
    const now = Date.now();
    if (now - this.lastTriggerTime < this.debounceMs) {
      console.log('LAE: Debounced, too soon since last trigger');
      return [];
    }
    this.lastTriggerTime = now;

    // Get current line and context
    const line = document.lineAt(position.line);
    const lineText = line.text.substring(0, position.character);
    console.log('LAE: Current line text:', `"${lineText}"`);

    // Don't provide completions for very short lines or inappropriate contexts
    if (lineText.trim().length < 1 || this.isInappropriateContext(lineText)) {
      console.log('LAE: Skipping due to short line or inappropriate context');
      return [];
    }

    // Get broader context
    const contextLines = this.getContextLines(document, position);
    const codeContext = contextLines.join('\n');

    try {
      const allProviders = this.pm.getAllProviders();
      console.log('LAE: Available providers:', allProviders.length);
      
      // Get only providers that have API keys configured
      const providers = this.pm.getConfiguredProviders();
      
      // Filter out rate-limited providers
      const availableProviders = providers.filter(provider => {
        const rateLimitExpiry = this.rateLimitedProviders.get(provider.name);
        if (rateLimitExpiry && Date.now() < rateLimitExpiry) {
          console.log(`LAE: ${provider.name} is rate limited until ${new Date(rateLimitExpiry).toLocaleTimeString()}`);
          return false;
        }
        return true;
      });
      
      console.log('LAE: Configured providers:', providers.map(p => p.name));
      console.log('LAE: Available providers (not rate limited):', availableProviders.map(p => p.name));
      
      if (availableProviders.length === 0) {
        console.log('LAE: No providers available (either not configured or rate limited)');
        return [];
      }

      const completions: vscode.InlineCompletionItem[] = [];

      // Get completions from each provider in parallel for speed
      const completionPromises = providers.map(async (provider) => {
        if (token.isCancellationRequested) {
          return null;
        }

        try {
          console.log(`LAE: Requesting completion from ${provider.name}`);
          const prompt = this.buildPrompt(codeContext, lineText, document.languageId);
          const completion = await provider.complete(prompt);
          console.log(`LAE: Got completion from ${provider.name}:`, `"${completion}"`);
          const cleanCompletion = this.cleanCompletion(completion);
          console.log(`LAE: Clean completion from ${provider.name}:`, `"${cleanCompletion}"`);

          if (cleanCompletion && cleanCompletion.length > 0) {
            return {
              insertText: cleanCompletion,
              range: new vscode.Range(position, position),
              command: {
                command: 'lae.acceptInlineCompletion',
                title: 'Accept AI Inline Completion',
                arguments: [cleanCompletion, provider.name]
              }
            } as vscode.InlineCompletionItem;
          }
        } catch (error: any) {
          const errorMessage = error.message || String(error);
          
          // Handle rate limiting (429 errors)
          if (errorMessage.includes('429') || errorMessage.includes('Too Many Requests')) {
            const rateLimitDuration = 30 * 1000; // 30 seconds
            const expiryTime = Date.now() + rateLimitDuration;
            this.rateLimitedProviders.set(provider.name, expiryTime);
            console.log(`LAE: ${provider.name} rate limited for 30 seconds until ${new Date(expiryTime).toLocaleTimeString()}`);
            
            // Show user-friendly message (only once per rate limit period)
            const lastShownKey = `rateLimitShown_${provider.name}`;
            if (!this[lastShownKey as keyof this] || (this[lastShownKey as keyof this] as number) < Date.now() - 60000) { // Show once per minute
              vscode.window.showInformationMessage(`${provider.name} is rate limited. Inline completions paused for 30 seconds.`);
              (this as any)[lastShownKey] = Date.now();
            }
          } else {
            console.log(`LAE: Error getting completion from ${provider.name}:`, errorMessage);
          }
        }
        return null;
      });

      const results = await Promise.all(completionPromises);
      const validCompletions = results.filter((item): item is vscode.InlineCompletionItem => item !== null);
      console.log('LAE: Final completions count:', validCompletions.length);

      return validCompletions;

    } catch (error) {
      console.error('LAE: Error providing AI completions:', error);
      return [];
    }
  }  private isLaravelFile(languageId: string): boolean {
    return ['php', 'blade', 'javascript', 'typescript', 'json', 'yaml', 'yml'].includes(languageId);
  }

  private isInappropriateContext(lineText: string): boolean {
    const trimmed = lineText.trim();
    return (
      trimmed.startsWith('//') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('/*') ||
      trimmed.includes('<?php') ||
      trimmed.length === 0
    );
  }

  private getContextLines(document: vscode.TextDocument, position: vscode.Position): string[] {
    const startLine = Math.max(0, position.line - 8);
    const endLine = Math.min(document.lineCount - 1, position.line + 3);
    const lines: string[] = [];

    for (let i = startLine; i <= endLine; i++) {
      lines.push(document.lineAt(i).text);
    }

    return lines;
  }

  private buildPrompt(contextLines: string, currentLine: string, languageId: string): string {
    const language = languageId === 'blade' ? 'Blade/PHP' : languageId.toUpperCase();

    return `You are an expert ${language} developer specializing in Laravel. Provide a concise inline code completion.

Current file context:
${contextLines}

Complete this line: "${currentLine}"

Requirements:
- Provide ONLY the exact text to insert at the cursor position
- Complete the current statement, function, or logical block naturally
- Maintain proper ${language} syntax and Laravel conventions
- Match the existing indentation and coding style
- Keep it concise but complete the logical unit
- For PHP/Laravel: use proper type hints, follow PSR standards
- Do not add extra comments, explanations, or line breaks unless completing a multi-line construct
- If completing a function call, include appropriate parameters
- If completing a control structure, include the opening brace

Completion (only the text to insert):`;
  }

  private cleanCompletion(completion: string): string {
    if (!completion) {
      return '';
    }

    // Remove any markdown code blocks
    completion = completion.replace(/^```[\w]*\n?/gm, '').replace(/```\s*$/gm, '').trim();

    // For inline completions, limit to reasonable length but allow multiple lines
    const lines = completion.split('\n');

    // Take up to maxLines for completion, but stop at empty lines or obvious end markers
    const relevantLines: string[] = [];
    for (const line of lines) {
      if (relevantLines.length >= this.maxLines) {
        break;
      }
      if (line.trim().startsWith('//') && relevantLines.length > 0) {
        continue; // Skip comments after code
      }
      relevantLines.push(line);
    }

    let result = relevantLines.join('\n').trim();

    // Remove trailing semicolons or braces that might be incomplete
    result = result.replace(/[;{}]+$/, '').trim();

    return result;
  }

  // Public method to get completions for quick pick menu
  public async getCompletionsForQuickPick(
    document: vscode.TextDocument,
    position: vscode.Position
  ): Promise<string[]> {
    const completions = await this.provideInlineCompletionItems(
      document,
      position,
      {} as vscode.InlineCompletionContext,
      {} as vscode.CancellationToken
    );

    if (Array.isArray(completions)) {
      return completions.map(c => typeof c.insertText === 'string' ? c.insertText : c.insertText.value);
    }
    return [];
  }
}

export function registerAICompletionProvider(context: vscode.ExtensionContext, pm: ProviderManager): AICompletionProvider {
  console.log('LAE: Registering AI completion provider');
  const provider = new AICompletionProvider(pm);
  
  // Create status bar item to show extension status
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.text = "$(robot) LAE";
  statusBarItem.tooltip = "Laravel AI Extension - Inline completions active";
  statusBarItem.command = 'lae.showCompletionOptions';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Register for all Laravel-related file types
  const supportedLanguages = [
    { language: 'php', scheme: 'file' },
    { language: 'blade', scheme: 'file' },
    { language: 'javascript', scheme: 'file' },
    { language: 'typescript', scheme: 'file' },
    { language: 'json', scheme: 'file' },
    { language: 'yaml', scheme: 'file' },
    { language: 'yml', scheme: 'file' }
  ];

  const disposables = supportedLanguages.map(selector => {
    console.log('LAE: Registering for language:', selector.language);
    return vscode.languages.registerInlineCompletionItemProvider(selector, provider);
  });

  context.subscriptions.push(...disposables);
  console.log('LAE: AI completion provider registered for', supportedLanguages.length, 'languages');

  // Register command to manually trigger completions (fallback)
  const triggerCommand = vscode.commands.registerCommand('lae.triggerAICompletion', async () => {
    console.log('LAE: Manual trigger command called');
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      console.log('LAE: Triggering inline completion manually');
      // Trigger inline completion
      await vscode.commands.executeCommand('editor.action.inlineSuggest.trigger');
    }
  });

  context.subscriptions.push(triggerCommand);

  // Register a test command to check if providers are working
  const testCommand = vscode.commands.registerCommand('lae.testInlineCompletion', async () => {
    console.log('LAE: Testing inline completion functionality');
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage('No active editor');
      return;
    }

    const position = editor.selection.active;
    const line = editor.document.lineAt(position.line);
    const lineText = line.text.substring(0, position.character);

    console.log('LAE: Test - Current line:', `"${lineText}"`);
    console.log('LAE: Test - Language:', editor.document.languageId);
    console.log('LAE: Test - Position:', position.line, position.character);

    const allProviders = pm.getAllProviders();
    console.log('LAE: Test - Total providers:', allProviders.map((p: any) => p.name));
    
    const configuredProviders = pm.getConfiguredProviders();
    console.log('LAE: Test - Configured providers:', configuredProviders.map((p: any) => p.name));

    if (configuredProviders.length === 0) {
      vscode.window.showErrorMessage('No AI providers configured. Please set API keys in settings.');
      return;
    }

    vscode.window.showInformationMessage(`Testing inline completions with ${configuredProviders.length} configured providers. Check developer console for logs.`);
  });

  context.subscriptions.push(testCommand);

  // Register command to handle completion acceptance
  const acceptCommand = vscode.commands.registerCommand('lae.acceptInlineCompletion', (completion: string, providerName: string) => {
    console.log(`LAE: Completion accepted from ${providerName}:`, completion);
    // The completion is already inserted by VSCode's inline completion system
    // This command can be used for additional logic if needed
  });

  // Register a command to reset rate limits (for debugging)
  const resetRateLimitsCommand = vscode.commands.registerCommand('lae.resetRateLimits', () => {
    const resetCount = (provider as AICompletionProvider).resetRateLimits();
    console.log(`LAE: Reset ${resetCount} rate limits`);
    vscode.window.showInformationMessage(`Reset ${resetCount} rate-limited providers.`);
  });

  context.subscriptions.push(resetRateLimitsCommand);

  return provider;
  
}