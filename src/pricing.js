// Estimated API spend per call, in millionths of a dollar. These are ESTIMATES: set the env vars to your real prices.
//   IMAGE_CALL_USD / ANALYSIS_CALL_USD  flat price per call (default 0.04 / 0.01)
//   IMAGE_IN_PER_M + IMAGE_OUT_PER_M    if both set, image calls are priced from the response's token usage instead
//   CHAT_IN_PER_M / CHAT_OUT_PER_M      vision/analysis calls from token usage (default 2.5 / 10 USD per million tokens)
const num = (v, d) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);
// USD per million tokens (input, output) by vision model. Env CHAT_IN_PER_M / CHAT_OUT_PER_M override. Check these against the OpenAI price page.
const CHAT_PRICES = { 'gpt-4o-mini': [0.15, 0.6], 'gpt-4o': [2.5, 10] };
function costMicros(kind, usage, model) {
  const [pin, pout] = CHAT_PRICES[model] || [2.5, 10];
  if (kind === 'analysis') {
    if (usage && usage.prompt_tokens != null) {
      return Math.round(usage.prompt_tokens * num(process.env.CHAT_IN_PER_M, pin) + (usage.completion_tokens || 0) * num(process.env.CHAT_OUT_PER_M, pout));
    }
    return Math.round(num(process.env.ANALYSIS_CALL_USD, 0.01) * 1e6);
  }
  if (process.env.IMAGE_IN_PER_M && process.env.IMAGE_OUT_PER_M && usage && usage.input_tokens != null) {
    return Math.round(usage.input_tokens * num(process.env.IMAGE_IN_PER_M, 0) + (usage.output_tokens || 0) * num(process.env.IMAGE_OUT_PER_M, 0));
  }
  return Math.round(num(process.env.IMAGE_CALL_USD, 0.04) * 1e6);
}
module.exports = { costMicros };
