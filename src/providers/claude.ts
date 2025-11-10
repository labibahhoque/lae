import { AIProvider } from './provider';

interface ClaudeResponse {
  content: Array<{
    text: string;
  }>;
  [key: string]: any;
}

export class ClaudeProvider implements AIProvider {
  id = 'claude';
  name = 'Anthropic Claude';
  apiKey: string | undefined;

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
  }

  async complete(prompt: string, opts: any = {}) {
    if (!this.apiKey) {
      throw new Error('Claude API key not set');
    }

    // Try different model names in order of preference (newest/best first)
    const modelOptions = [
      'claude-3-5-sonnet-20241022',  // Latest and most capable
      'claude-3-5-haiku-20241022',   // Latest fast model
      'claude-3-haiku-20240307',     // Current fallback
      'claude-3-sonnet-20240229',    // Previous version
      'claude-3-opus-20240229'       // Most capable but slower
    ];

    let lastError: Error | null = null;

    for (const model of modelOptions) {
      try {
        const body = {
          model: model,
          max_tokens: opts.maxTokens || 512,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        };

        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const errorText = await res.text();
          throw new Error(`Claude API error (${model}): ${res.status} ${res.statusText} - ${errorText}`);
        }

        const j = (await res.json()) as ClaudeResponse;

        if (j.content && j.content.length > 0) {
          return j.content.map(c => c.text).join('\n');
        }

        // If we get here, the response format might be different
        return JSON.stringify(j);
      } catch (err: any) {
        lastError = err;
        console.log(`Claude model ${model} failed: ${err.message}`);
        // Continue to next model
      }
    }

    // If all models failed, throw the last error
    throw lastError || new Error('All Claude models failed');
  }
}