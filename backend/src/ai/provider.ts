/**
 * Model providers (M34). The service only sees this interface: OpenRouter in development, preview and production; a fake
 * with recorded answers in every automated test (D25), so tests never need a key or spend anything.
 */
export type Completion = { text: string; model: string; inputTokens: number; outputTokens: number; cachedTokens: number; costUsd: number };
export type CompletionRequest = { model: string; system: string; user: string; maxTokens: number; signal?: AbortSignal };
export type Provider = { name: string; test?: boolean; complete: (r: CompletionRequest) => Promise<Completion> };

export class ProviderError extends Error {}

/** OpenRouter's chat completions API, asking for a JSON object and the call's cost. */
export function openRouter(apiKey: string, appUrl: string): Provider {
  return {
    name: 'openrouter',
    async complete({ model, system, user, maxTokens, signal }) {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', signal,
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'HTTP-Referer': appUrl, 'X-Title': 'WeKan AI Studios' },
        body: JSON.stringify({
          model, max_tokens: maxTokens, temperature: 0.2, response_format: { type: 'json_object' }, usage: { include: true },
          // Short structured tasks: no hidden reasoning, which would spend the token budget before any answer.
          reasoning: { enabled: false },
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        }),
      });
      if (!res.ok) throw new ProviderError('provider HTTP ' + res.status);
      const body = await res.json() as {
        model?: string; choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number; prompt_tokens_details?: { cached_tokens?: number } };
      };
      const text = body.choices?.[0]?.message?.content;
      if (typeof text !== 'string') throw new ProviderError('provider returned no content');
      const u = body.usage ?? {};
      return { text, model: body.model ?? model, inputTokens: u.prompt_tokens ?? 0, outputTokens: u.completion_tokens ?? 0, cachedTokens: u.prompt_tokens_details?.cached_tokens ?? 0, costUsd: u.cost ?? 0 };
    },
  };
}

/**
 * The fake provider for tests: answers per task from recorded JSON (or a function of the prompt). Token counts are
 * estimated from the text length; the cost is what the test says, so caps can be exercised.
 */
export function fakeProvider(answers: Record<string, string | ((user: string) => string)>, opts: { costUsd?: number; fail?: boolean } = {}): Provider & { calls: { task: string; user: string }[] } {
  const calls: { task: string; user: string }[] = [];
  return {
    name: 'fake', test: true, calls,
    async complete({ model, system, user }) {
      const task = /^TASK:(\S+)/m.exec(system)?.[1] ?? '';
      calls.push({ task, user });
      if (opts.fail) throw new ProviderError('fake failure');
      const a = answers[task];
      if (a === undefined) throw new ProviderError('no recorded answer for ' + task);
      const text = typeof a === 'function' ? a(user) : a;
      return { text, model, inputTokens: Math.ceil((system.length + user.length) / 4), outputTokens: Math.ceil(text.length / 4), cachedTokens: 0, costUsd: opts.costUsd ?? 0.001 };
    },
  };
}
