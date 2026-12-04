import type { ChatMessage } from '../types/index.js';

export class ConversationMemory {
  private messages: ChatMessage[] = [];
  private readonly maxMessages: number;

  constructor(maxMessages = 40) {
    this.maxMessages = Math.max(4, maxMessages);
  }

  public add(message: ChatMessage): void {
    this.messages.push(message);
    this.trim();
  }

  public getAll(): ChatMessage[] {
    return [...this.messages];
  }

  public clear(): void {
    this.messages = [];
  }

  private trim(): void {
    if (this.messages.length <= this.maxMessages) return;
    const systemMsgs = this.messages.filter((m) => m.role === 'system');
    const nonSystem = this.messages.filter((m) => m.role !== 'system');
    const keepCount = Math.max(2, this.maxMessages - systemMsgs.length);
    this.messages = [...systemMsgs, ...nonSystem.slice(-keepCount)];
  }
}
