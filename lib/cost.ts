// DeepSeek V3 公开报价(¥ / 1M tokens),数值随官方调整
const DEEPSEEK_INPUT_PER_M = 1.0;
const DEEPSEEK_OUTPUT_PER_M = 2.0;

export function estimateCost(args: {
  promptTokens: number;
  outputTokens: number;
}): number {
  return (
    (args.promptTokens / 1_000_000) * DEEPSEEK_INPUT_PER_M +
    (args.outputTokens / 1_000_000) * DEEPSEEK_OUTPUT_PER_M
  );
}

export function formatCNY(value: number): string {
  if (value <= 0) return "¥0";
  if (value < 1) return `¥${value.toFixed(4)}`;
  return `¥${value.toFixed(2)}`;
}

export function formatLatency(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
