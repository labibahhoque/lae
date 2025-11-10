import { AIProvider } from './provider';

interface OpenAIResponse {
  output?: { content?: string }[];
  choices?: { 
    text?: string;
    message?: { content?: string };
  }[];
  [key: string]: any;
}

export class OpenAIProvider implements AIProvider {
  id = 'openai';
  name = 'OpenAI (GPT)';
  apiKey: string | undefined;

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
  }

  async complete(prompt: string, opts: any = {}) {
  if (!this.apiKey) {
    throw new Error('OpenAI API key not set');
  }

  const body = {
    model: opts.model || 'gpt-4o-mini',
    messages: [
      {
        role: 'user',
        content: prompt
      }
    ],
    max_tokens: opts.maxTokens || 512,
  };

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API error: ${res.status} ${res.statusText}`);
  }

  const j = (await res.json()) as OpenAIResponse;

  if (j.choices && j.choices[0]) {
    return (
      j.choices[0].message?.content ||
      j.choices[0].text ||
      JSON.stringify(j)
    );
  }

  return JSON.stringify(j);
}


}
