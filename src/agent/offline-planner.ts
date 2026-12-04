import type { ToolCallRequest, ToolDefinition } from '../types/index.js';

export interface OfflinePlan {
  toolCalls: ToolCallRequest[];
  directAnswer?: string;
}

function extractFileToken(input: string): string | null {
  const match = input.match(/([a-zA-Z0-9_./\\-]+\.(?:txt|md|json|csv|html))/i);
  return match ? match[1] : null;
}

/**
 * Deterministic offline planner that maps natural-language requests (EN/ZH)
 * or explicit `/tool <name> <json>` commands into structured tool calls.
 */
export function planOfflineActions(
  userInput: string,
  availableTools: ToolDefinition[]
): OfflinePlan {
  const trimmed = userInput.trim();
  const lower = trimmed.toLowerCase();
  const toolNames = new Set(availableTools.map((t) => t.name));

  // Explicit slash command: `/tool <name> <jsonArgs>`
  if (trimmed.startsWith('/tool ')) {
    const rest = trimmed.slice(6).trim();
    const spaceIdx = rest.indexOf(' ');
    const name = spaceIdx === -1 ? rest : rest.slice(0, spaceIdx).trim();
    const rawJson = spaceIdx === -1 ? '{}' : rest.slice(spaceIdx + 1).trim();
    try {
      const parsed = rawJson ? (JSON.parse(rawJson) as Record<string, unknown>) : {};
      return {
        toolCalls: [{ id: `offline_${Date.now()}`, name, arguments: parsed }],
      };
    } catch (err) {
      return {
        toolCalls: [],
        directAnswer: `Invalid JSON arguments for /tool ${name}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  // 1. Task creation
  if (/^(add|create)\s+task\b/i.test(trimmed) || /^(创建|新增|添加)任务/.test(trimmed)) {
    const title = trimmed
      .replace(/^(add|create)\s+task[:\s]*/i, '')
      .replace(/^(创建|新增|添加)任务[:：\s]*/, '')
      .trim();
    const priorityMatch = trimmed.match(/\b(urgent|high|medium|low)\s*$/i);
    const priority = priorityMatch ? priorityMatch[1].toLowerCase() : 'medium';
    const cleanTitle = priorityMatch
      ? title.replace(/\s*\b(urgent|high|medium|low)\s*$/i, '').trim()
      : title;
    if (cleanTitle && toolNames.has('task_create')) {
      return {
        toolCalls: [
          {
            id: `offline_${Date.now()}`,
            name: 'task_create',
            arguments: { title: cleanTitle, priority },
          },
        ],
      };
    }
  }

  // 2. Task prioritization
  if (/\bprioritize\s+tasks?\b/i.test(lower) || /任务(排序|优先级)/.test(trimmed)) {
    if (toolNames.has('task_prioritize')) {
      return {
        toolCalls: [{ id: `offline_${Date.now()}`, name: 'task_prioritize', arguments: {} }],
      };
    }
  }

  // 3. Task update / complete
  const taskIdMatch = trimmed.match(/\b(task_[a-f0-9]+)\b/i);
  if (taskIdMatch && /\b(done|complete|finish|in_progress)\b/i.test(lower)) {
    const status = /in_progress/i.test(lower) ? 'in_progress' : 'done';
    if (toolNames.has('task_update')) {
      return {
        toolCalls: [
          {
            id: `offline_${Date.now()}`,
            name: 'task_update',
            arguments: { id: taskIdMatch[1], status },
          },
        ],
      };
    }
  }

  // 4. Task listing
  if (/\b(list|show)\s+tasks?\b/i.test(lower) || /(查看|列出)任务|任务列表/.test(trimmed)) {
    if (toolNames.has('task_list')) {
      return {
        toolCalls: [{ id: `offline_${Date.now()}`, name: 'task_list', arguments: {} }],
      };
    }
  }

  // 5. Note saving
  if (/^(save|create)\s+note\b/i.test(trimmed) || /^(保存|创建)笔记/.test(trimmed)) {
    const body = trimmed
      .replace(/^(save|create)\s+note[:\s]*/i, '')
      .replace(/^(保存|创建)笔记[:：\s]*/, '')
      .trim();
    const sepIdx = body.search(/[:：]/);
    const title = sepIdx > 0 ? body.slice(0, sepIdx).trim() : 'Quick Note';
    const content = sepIdx > 0 ? body.slice(sepIdx + 1).trim() : body;
    if (content && toolNames.has('note_save')) {
      return {
        toolCalls: [
          {
            id: `offline_${Date.now()}`,
            name: 'note_save',
            arguments: { title, content },
          },
        ],
      };
    }
  }

  // 6. File summarize / read / extract
  const fileToken = extractFileToken(trimmed);
  if (fileToken) {
    if (/\b(extract|parse|fields)\b/i.test(lower) || /(提取|解析)/.test(trimmed)) {
      if (toolNames.has('doc_extract')) {
        return {
          toolCalls: [
            { id: `offline_${Date.now()}`, name: 'doc_extract', arguments: { path: fileToken } },
          ],
        };
      }
    }
    if (/\b(summarize|summary|overview)\b/i.test(lower) || /(总结|摘要|概览)/.test(trimmed)) {
      if (toolNames.has('workspace_summarize')) {
        return {
          toolCalls: [
            {
              id: `offline_${Date.now()}`,
              name: 'workspace_summarize',
              arguments: { path: fileToken },
            },
          ],
        };
      }
    }
    if (toolNames.has('workspace_read')) {
      return {
        toolCalls: [
          { id: `offline_${Date.now()}`, name: 'workspace_read', arguments: { path: fileToken } },
        ],
      };
    }
  }

  // 7. Extract from inline text
  if (/^extract[:\s]/i.test(trimmed) || /^提取[:：\s]/.test(trimmed)) {
    const text = trimmed.replace(/^(extract|提取)[:：\s]*/i, '').trim();
    if (text && toolNames.has('doc_extract')) {
      return {
        toolCalls: [
          { id: `offline_${Date.now()}`, name: 'doc_extract', arguments: { text } },
        ],
      };
    }
  }

  // 8. Workspace search
  if (/^(search|find)\s+/i.test(trimmed) || /^(搜索|查找)\s*/.test(trimmed)) {
    const query = trimmed
      .replace(/^(search|find)\s+(for\s+)?/i, '')
      .replace(/^(搜索|查找)\s*/, '')
      .trim();
    if (query && toolNames.has('workspace_search')) {
      return {
        toolCalls: [
          { id: `offline_${Date.now()}`, name: 'workspace_search', arguments: { query } },
        ],
      };
    }
  }

  // 9. List workspace files
  if (/\b(list|show)\s+files?\b/i.test(lower) || /(列出|查看)文件|文件列表/.test(trimmed)) {
    if (toolNames.has('workspace_list')) {
      return {
        toolCalls: [{ id: `offline_${Date.now()}`, name: 'workspace_list', arguments: {} }],
      };
    }
  }

  // 10. Plugin shortcuts (catalog, triage, report)
  if (/\b(catalog|sku|product)\b/i.test(lower) && toolNames.has('catalog_lookup')) {
    const q = trimmed.replace(/^(catalog|lookup|search)\s*/i, '').trim();
    return {
      toolCalls: [
        {
          id: `offline_${Date.now()}`,
          name: 'catalog_lookup',
          arguments: { query: q === 'catalog' ? '' : q },
        },
      ],
    };
  }

  if (/^triage[:\s]/i.test(trimmed) && toolNames.has('support_triage')) {
    const msg = trimmed.replace(/^triage[:\s]*/i, '').trim();
    return {
      toolCalls: [
        { id: `offline_${Date.now()}`, name: 'support_triage', arguments: { message: msg } },
      ],
    };
  }

  if (/^(generate\s+report|report)\b/i.test(lower) && toolNames.has('report_generate')) {
    const title = trimmed.replace(/^(generate\s+report|report)[:\s]*/i, '').trim() || 'Operations Report';
    return {
      toolCalls: [
        {
          id: `offline_${Date.now()}`,
          name: 'report_generate',
          arguments: { title, highlights: ['Generated in deterministic offline mode.'] },
        },
      ],
    };
  }

  // Default offline help
  const listText = availableTools.map((t) => `- ${t.name}: ${t.description}`).join('\n');
  return {
    toolCalls: [],
    directAnswer:
      `[Offline Tool-Mode] No LLM API key is configured, so claw-ops is running deterministically.\n` +
      `Try commands like:\n` +
      `- "list files" / "read welcome.md" / "summarize q4-report.md" / "search <keyword>"\n` +
      `- "add task Prepare Q1 budget high" / "list tasks" / "prioritize tasks"\n` +
      `- "extract <file.txt>" / "save note Title: body"\n` +
      `- "/tool <tool_name> {\"key\":\"value\"}"\n\n` +
      `Available tools (${availableTools.length}):\n${listText}`,
  };
}
