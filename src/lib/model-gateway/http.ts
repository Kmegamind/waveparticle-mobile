import type { ModelProvider } from "./types";

const DEFAULT_MAX_TOKENS = 1024;

/** One answer and the tokens the provider reported for it (null when it reported none). */
export type ModelAnswer = {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

export type ModelCall = (input: {
  prompt: string;
  signal: AbortSignal;
  maxTokens?: number;
}) => Promise<ModelAnswer>;

/**
 * What the provider answered when a call failed (#552): its HTTP status number, "network" when the
 * request itself failed, or "empty" when a 2xx answer had no text. Logged so a 429 (too many
 * requests), 401 (key), 402 (credit) and 5xx (provider) can be told apart. Never the body.
 */
export type ProviderStatus = number | "network" | "empty";

/** The failure of one provider call. Its message stays "request"; `status` says why. */
export class ProviderRequestError extends Error {
  readonly status: ProviderStatus;
  constructor(status: ProviderStatus) {
    super("request");
    this.status = status;
  }
}

/** The provider status of a failed call, or undefined when the error did not come from it. */
export function providerStatusOf(error: unknown): ProviderStatus | undefined {
  return error instanceof ProviderRequestError ? error.status : undefined;
}

const tokenCount = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * One call to the provider's chat endpoint, with the token counts of its `usage` (#476: the prompt
 * lab records them). The key goes in the request header only; it is never part of an answer or an
 * error. Any failure throws a `ProviderRequestError` (message "request") with the status (#552).
 */
export function createHttpModelCall(options: {
  apiKey: string;
  apiUrl: string;
  model: string;
  fetchImpl?: typeof fetch;
  maxTokens?: number;
}): ModelCall {
  const fetchImpl = options.fetchImpl ?? fetch;
  return async ({ prompt, signal, maxTokens }) => {
    let response: Response;
    try {
      response = await fetchImpl(options.apiUrl, {
        method: "POST",
        signal,
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: options.model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: maxTokens ?? options.maxTokens ?? DEFAULT_MAX_TOKENS,
        }),
      });
    } catch (error) {
      // An aborted call keeps its own error; only a request that could not be made is "network".
      if (signal.aborted) throw error;
      throw new ProviderRequestError("network");
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ProviderRequestError(response.status);
    }
    const payload = (await response.json()) as {
      choices?: { message?: { content?: unknown } }[];
      usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.trim() === "") {
      throw new ProviderRequestError("empty");
    }
    return {
      text: content,
      inputTokens: tokenCount(payload.usage?.prompt_tokens),
      outputTokens: tokenCount(payload.usage?.completion_tokens),
    };
  };
}

export function createHttpModelProvider(options: {
  apiKey: string;
  apiUrl: string;
  model: string;
  fetchImpl?: typeof fetch;
  maxTokens?: number;
}): ModelProvider {
  const call = createHttpModelCall(options);
  return async ({ prompt, signal }) => (await call({ prompt, signal })).text;
}
