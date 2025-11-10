import { AIProvider } from './provider';

interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{
        text: string;
      }>;
    };
  }>;
  [key: string]: any;
}

export class GeminiProvider implements AIProvider {
  id = 'gemini';
  name = 'Google Gemini';
  apiKey: string | undefined;

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
  }

  async complete(prompt: string, opts: any = {}) {
    if (!this.apiKey) {
      throw new Error('Gemini API key not set');
    }

    // Try different model names in order of preference (newest/best first)
    const modelOptions = [
      'gemini-1.5-flash',      // Latest fast model
      'gemini-1.5-pro',        // Latest capable model
      'gemini-pro',            // Legacy model
      'gemini-pro-vision'      // Vision-capable legacy model
    ];

    let lastError: Error | null = null;

    for (const model of modelOptions) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`;

        const body = {
          contents: [
            {
              parts: [
                {
                  text: prompt
                }
              ]
            }
          ],
          generationConfig: {
            maxOutputTokens: opts.maxTokens || 512,
          }
        };

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const errorText = await res.text();
          throw new Error(`Gemini API error (${model}): ${res.status} ${res.statusText} - ${errorText}`);
        }

        const j = (await res.json()) as GeminiResponse;

        if (j.candidates && j.candidates.length > 0 && j.candidates[0].content.parts.length > 0) {
          return j.candidates[0].content.parts.map(p => p.text).join('\n');
        }

        // If we get here, the response format might be different
        return JSON.stringify(j);
      } catch (err: any) {
        lastError = err;
        console.log(`Gemini model ${model} failed: ${err.message}`);
        // Continue to next model
      }
    }

    // If all models failed, throw the last error
    throw lastError || new Error('All Gemini models failed');
  }
}