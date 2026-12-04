import type { BudgetConfig, BudgetSnapshot } from '../types/index.js';

export class BudgetExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BudgetExceededError';
  }
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Conservative cross-language approximation (handles English & CJK)
  return Math.max(1, Math.ceil(text.length / 3));
}

export class BudgetTracker {
  private readonly maxSteps: number;
  private readonly maxTokensPerRun: number;
  private stepsUsed = 0;
  private tokensUsed = 0;

  constructor(config: BudgetConfig) {
    this.maxSteps = Math.max(1, config.maxSteps);
    this.maxTokensPerRun = Math.max(100, config.maxTokensPerRun);
  }

  public beginStep(): number {
    if (this.stepsUsed >= this.maxSteps) {
      throw new BudgetExceededError(
        `Step budget exceeded (${this.stepsUsed}/${this.maxSteps}).`
      );
    }
    this.stepsUsed += 1;
    return this.stepsUsed;
  }

  public addTokens(count: number): void {
    const safeCount = Math.max(0, Math.floor(count));
    this.tokensUsed += safeCount;
    if (this.tokensUsed > this.maxTokensPerRun) {
      throw new BudgetExceededError(
        `Token budget exceeded (${this.tokensUsed}/${this.maxTokensPerRun}).`
      );
    }
  }

  public canContinue(): boolean {
    return this.stepsUsed < this.maxSteps && this.tokensUsed <= this.maxTokensPerRun;
  }

  public snapshot(): BudgetSnapshot {
    return {
      stepsUsed: this.stepsUsed,
      maxSteps: this.maxSteps,
      tokensUsed: this.tokensUsed,
      maxTokensPerRun: this.maxTokensPerRun,
    };
  }
}
