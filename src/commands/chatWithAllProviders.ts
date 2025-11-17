import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";

// Helper function to detect PHP/Laravel questions
function isPHPQuestion(question: string): boolean {
  const lowerQuestion = question.toLowerCase();
  const phpKeywords = [
    'php', 'laravel', 'controller', 'model', 'migration', 'blade', 'artisan',
    'eloquent', 'middleware', 'route', 'request', 'response', 'validation',
    'database', 'query', 'relationship', 'migration', 'seeder', 'factory',
    'composer', 'namespace', 'class', 'function', 'method', 'property',
    'trait', 'interface', 'abstract', 'extends', 'implements', 'use',
    'public', 'private', 'protected', 'static', 'const', 'array', 'string',
    'int', 'bool', 'float', 'null', 'true', 'false', 'foreach', 'for',
    'while', 'if', 'else', 'switch', 'case', 'try', 'catch', 'finally'
  ];

  return phpKeywords.some(keyword => lowerQuestion.includes(keyword));
}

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

      const providers = pm.getConfiguredProviders();
      if (providers.length === 0) {
        vscode.window.showErrorMessage("No AI providers with valid API keys configured. Please set API keys in VS Code settings.");
        return;
      }

      const responses: { provider: string; response: string; error?: string; truncated?: boolean }[] = [];

      // Detect if this is a PHP/Laravel related question
      const isPHPCodeQuestion = isPHPQuestion(question);

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Querying all AI providers...",
          cancellable: false,
        },
        async (progress) => {
          // Query providers in parallel for speed
          const promises = providers.map(async (provider, index) => {
            try {
              progress.report({
                increment: (100 / providers.length) * (index + 1),
                message: `Querying ${provider.name}...`
              });

              // Enhanced prompt with PHP-specific instructions if needed
              let enhancedPrompt: string;
              if (isPHPCodeQuestion) {
                enhancedPrompt = `You are an expert PHP/Laravel developer. Provide a comprehensive and complete answer to the following question. Be thorough and detailed in your response.

IMPORTANT PHP REQUIREMENTS:
- ALL PHP code MUST start with <?php tag on the first line
- Provide complete, working PHP code without any truncation
- Include all necessary PHP opening and closing tags
- Never truncate code mid-statement or mid-function
- If providing multiple code examples, ensure each is complete
- Include proper namespace declarations, use statements, and class structures
- Follow PSR standards and Laravel conventions
- Complete all functions, methods, and code blocks fully

Question: ${question}

Guidelines:
- Provide complete, working code examples when relevant
- Explain concepts thoroughly but concisely
- Include all necessary imports, dependencies, and setup
- Don't truncate code or explanations mid-sentence
- If the answer is complex, break it down into clear sections
- For PHP code: ALWAYS include <?php tag and complete all code blocks

Answer:`;
              } else {
                enhancedPrompt = `Please provide a comprehensive and complete answer to the following question. Be thorough and detailed in your response. If providing code examples, include the complete, working code without truncation.

Question: ${question}

Guidelines:
- Provide complete, working code examples when relevant
- Explain concepts thoroughly but concisely
- Include all necessary imports, dependencies, and setup
- Don't truncate code or explanations mid-sentence
- If the answer is complex, break it down into clear sections

Answer:`;
              }

              const response = await provider.complete(enhancedPrompt, {
                model: 'gpt-4o-mini',
                maxTokens: isPHPCodeQuestion ? 3000 : 2000 // Increased token limit for PHP questions
              });

              // Check if response seems truncated (more thorough check for PHP)
              let isTruncated = false;
              if (isPHPCodeQuestion) {
                isTruncated = response.length > 100 &&
                  (response.endsWith('...') ||
                   response.endsWith('```') ||
                   response.match(/\n```[a-z]*$/i) !== null ||
                   !response.match(/[.!?]$/) ||
                   response.includes('incomplete') ||
                   response.includes('truncated') ||
                   // PHP-specific truncation checks
                   response.match(/<\?php\s*$/) !== null || // Ends with just <?php
                   response.match(/class\s+\w+\s*\{?\s*$/) !== null || // Ends with incomplete class
                   response.match(/function\s+\w+\s*\([^)]*$/) !== null || // Ends with incomplete function
                   response.match(/public\s+function\s+\w+\s*\([^)]*$/) !== null || // Ends with incomplete method
                   (!response.includes('<?php') && response.includes('php'))); // Contains PHP code but no opening tag
              } else {
                isTruncated = response.length > 100 &&
                  (response.endsWith('...') ||
                   response.endsWith('```') ||
                   response.match(/\n```[a-z]*$/i) !== null ||
                   !response.match(/[.!?]$/) ||
                   response.includes('incomplete') ||
                   response.includes('truncated'));
              }

              responses.push({
                provider: provider.name,
                response,
                truncated: isTruncated
              });
            } catch (err: any) {
              responses.push({
                provider: provider.name,
                response: "",
                error: err.message
              });
            }
          });

          await Promise.all(promises);
        }
      );

      // Sort responses: successful first, then errors
      responses.sort((a, b) => {
        if (a.error && !b.error) {
          return 1;
        }
        if (!a.error && b.error) {
          return -1;
        }
        return 0;
      });

      // Create a markdown document with all responses
      const content = `# AI Responses for: "${question}"\n\n${responses.map(r => {
        let responseContent = r.error ? `*Error: ${r.error}*` : r.response;

        // Add truncation warning if detected
        if (r.truncated) {
          responseContent += `\n\n⚠️ **Warning:** This response appears to be truncated. The AI provider may have hit token limits.`;
        }

        return `## ${r.provider}\n\n${responseContent}\n\n---\n`;
      }).join('\n')}

---
*Generated on ${new Date().toLocaleString()}*`;

      const doc = await vscode.workspace.openTextDocument({
        content,
        language: "markdown",
      });
      await vscode.window.showTextDocument(doc);

      // Show summary
      const successCount = responses.filter(r => !r.error).length;
      const truncatedCount = responses.filter(r => r.truncated).length;

      if (successCount === 0) {
        vscode.window.showErrorMessage("All AI providers failed to respond.");
      } else if (truncatedCount > 0) {
        vscode.window.showWarningMessage(`${successCount} providers responded, but ${truncatedCount} responses appear truncated due to token limits.`);
      } else {
        vscode.window.showInformationMessage(`${successCount} AI providers responded successfully.`);
      }
    }
  );

  context.subscriptions.push(disposable);
}