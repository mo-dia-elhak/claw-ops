import type { ToolContext, ToolDefinition, ToolExecutionResult } from '../types/index.js';

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition>();

  public register(tool: ToolDefinition): void {
    if (!tool.name || typeof tool.execute !== 'function') {
      throw new Error(`Invalid tool definition: ${tool?.name ?? 'unknown'}`);
    }
    this.tools.set(tool.name, tool);
  }

  public registerMany(tools: ToolDefinition[]): void {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  public get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  public list(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  public async execute(
    name: string,
    args: Record<string, unknown>,
    context: ToolContext
  ): Promise<ToolExecutionResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return {
        ok: false,
        summary: `Unknown tool "${name}".`,
        error: `Tool "${name}" is not registered.`,
      };
    }

    try {
      return await tool.execute(args ?? {}, context);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        summary: `Tool "${name}" failed: ${message}`,
        error: message,
      };
    }
  }
}
