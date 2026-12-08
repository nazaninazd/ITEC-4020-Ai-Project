// services/aiClient.js
// Sends one prompt to the language model and returns its text, token counts and latency.
// Works with OpenAI (ChatGPT API) or Anthropic (Claude API), picked by AI_PROVIDER in .env.
// The API key is read from an environment variable and never appears in the code.
//
// AI_PROVIDER=mock is a local stand-in for testing the pipeline without an API key or cost.
// Mock output is NOT a real model and must never be reported as an evaluation result.

const PROVIDERS = {
  openai: { keyVar: 'OPENAI_API_KEY', defaultModel: 'gpt-4o-mini' },
  anthropic: { keyVar: 'ANTHROPIC_API_KEY', defaultModel: 'claude-haiku-5-5' },
  mock: { keyVar: null, defaultModel: 'mock-genre-overlap' },
};

// The server has no API key or the provider name is wrong -> 503 Service Unavailable
class AIConfigError extends Error {}
// The provider answered with an error, timed out, or could not be reached -> 502 Bad Gateway
class AIProviderError extends Error {}

function getConfig() {
  const provider = (process.env.AI_PROVIDER || 'openai').toLowerCase();
  const info = PROVIDERS[provider];
  if (!info) throw new AIConfigError(`Unknown AI_PROVIDER "${provider}". Use openai, anthropic or mock.`);
  const apiKey = info.keyVar ? process.env[info.keyVar] : 'none';
  if (!apiKey) throw new AIConfigError(`${info.keyVar} is not set on the server.`);
  return {
    provider,
    apiKey,
    model: process.env.AI_MODEL || info.defaultModel,
    // Any OpenAI-compatible service works: OpenAI (default), Google Gemini, Groq, Ollama...
    baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    timeoutMs: Number(process.env.AI_TIMEOUT_MS) || 30000,
    maxOutputTokens: Number(process.env.AI_MAX_OUTPUT_TOKENS) || 4000,
    temperature: process.env.AI_TEMPERATURE === undefined || process.env.AI_TEMPERATURE === ''
      ? undefined
      : Number(process.env.AI_TEMPERATURE),
  };
}

async function postJson(url, headers, body, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    if (!response.ok) {
      const detail = data?.error?.message || data?.error?.type || text.slice(0, 200);
      throw new AIProviderError(`AI provider returned HTTP ${response.status}: ${detail}`);
    }
    return data;
  } catch (error) {
    if (error instanceof AIProviderError) throw error;
    if (error.name === 'AbortError') throw new AIProviderError(`AI provider did not answer within ${timeoutMs} ms`);
    throw new AIProviderError(`Could not reach the AI provider: ${error.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI(cfg, system, user) {
  const body = {
    model: cfg.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    response_format: { type: 'json_object' },
    max_completion_tokens: cfg.maxOutputTokens,
  };
  if (cfg.temperature !== undefined) body.temperature = cfg.temperature;
  const data = await postJson(`${cfg.baseUrl}/chat/completions`,
    { Authorization: `Bearer ${cfg.apiKey}` }, body, cfg.timeoutMs);
  return {
    text: data.choices?.[0]?.message?.content ?? '',
    stopReason: data.choices?.[0]?.finish_reason === 'length' ? 'max_tokens' : data.choices?.[0]?.finish_reason,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
  };
}

async function callAnthropic(cfg, system, user) {
  const body = {
    model: cfg.model,
    max_tokens: cfg.maxOutputTokens,
    system,
    messages: [{ role: 'user', content: user }],
  };
  if (cfg.temperature !== undefined) body.temperature = cfg.temperature;
  const data = await postJson('https://api.anthropic.com/v1/messages',
    { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' }, body, cfg.timeoutMs);
  return {
    text: (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join(''),
    stopReason: data.stop_reason,
    inputTokens: data.usage?.input_tokens ?? 0,
    outputTokens: data.usage?.output_tokens ?? 0,
  };
}

// Local stand-in: ranks candidates by how many of the user's liked genres they share.
// No network, no cost. Only for testing that the pipeline runs.
async function callMock(cfg, system, user, mockInput) {
  const liked = new Map();
  for (const r of mockInput.ratings) {
    if (r.rating < 3.5) continue;
    for (const g of r.genres || []) liked.set(g, (liked.get(g) || 0) + (r.rating - 3));
  }
  const scored = mockInput.candidates.map((c, i) => ({
    c,
    score: c.genres.reduce((s, g) => s + (liked.get(g) || 0), 0) - i * 0.01,
  })).sort((a, b) => b.score - a.score);
  const recommendations = scored.slice(0, mockInput.limit).map(({ c }) => ({
    movieId: c.id,
    title: c.title,
    reason: `Shares genres you rate highly (${c.genres.slice(0, 2).join(', ')}).`,
  }));
  const text = JSON.stringify({ recommendations });
  return { text, inputTokens: Math.ceil((system.length + user.length) / 4), outputTokens: Math.ceil(text.length / 4) };
}

// Send one prompt. Returns { text, inputTokens, outputTokens, latencyMs, provider, model }.
async function complete({ system, user, mockInput }) {
  const cfg = getConfig();
  const started = Date.now();
  let result;
  if (cfg.provider === 'openai') result = await callOpenAI(cfg, system, user);
  else if (cfg.provider === 'anthropic') result = await callAnthropic(cfg, system, user);
  else result = await callMock(cfg, system, user, mockInput);
  return { ...result, latencyMs: Date.now() - started, provider: cfg.provider, model: cfg.model };
}

// Cost of one call in US dollars, from the prices per million tokens set in .env.
// Returns null when the prices are not set, so nobody reports a made-up cost.
function costOf(inputTokens, outputTokens) {
  const inPrice = Number(process.env.AI_PRICE_INPUT_PER_MTOK);
  const outPrice = Number(process.env.AI_PRICE_OUTPUT_PER_MTOK);
  if (!process.env.AI_PRICE_INPUT_PER_MTOK || !process.env.AI_PRICE_OUTPUT_PER_MTOK
      || Number.isNaN(inPrice) || Number.isNaN(outPrice)) return null;
  return (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000;
}

module.exports = { complete, costOf, getConfig, AIConfigError, AIProviderError };
