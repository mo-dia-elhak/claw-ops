import type { ToolDefinition } from '../types/index.js';
import {
  workspaceListTool,
  workspaceReadTool,
  workspaceSearchTool,
  workspaceSummarizeTool,
} from './workspace-files.js';
import {
  noteSaveTool,
  taskCreateTool,
  taskListTool,
  taskPrioritizeTool,
  taskUpdateTool,
} from './task-manager.js';
import { docExtractTool, docFormatTableTool } from './doc-extractor.js';
import { ToolRegistry } from './registry.js';

export const BUILTIN_TOOLS: ToolDefinition[] = [
  workspaceListTool,
  workspaceReadTool,
  workspaceSearchTool,
  workspaceSummarizeTool,
  taskCreateTool,
  taskUpdateTool,
  taskListTool,
  taskPrioritizeTool,
  noteSaveTool,
  docExtractTool,
  docFormatTableTool,
];

export function createDefaultToolRegistry(extraTools: ToolDefinition[] = []): ToolRegistry {
  const registry = new ToolRegistry();
  registry.registerMany(BUILTIN_TOOLS);
  registry.registerMany(extraTools);
  return registry;
}

export { ToolRegistry };
