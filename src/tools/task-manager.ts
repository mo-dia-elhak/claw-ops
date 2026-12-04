import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { NoteItem, TaskItem, ToolDefinition } from '../types/index.js';
import { resolveSafePath } from '../security/sandbox.js';

const PRIORITY_WEIGHT: Record<TaskItem['priority'], number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

async function getTasksFile(workspaceDir: string): Promise<string> {
  const safe = await resolveSafePath(workspaceDir, path.join('.claw-ops', 'tasks.json'));
  await fs.mkdir(path.dirname(safe), { recursive: true });
  return safe;
}

export async function readTasks(workspaceDir: string): Promise<TaskItem[]> {
  const file = await getTasksFile(workspaceDir);
  try {
    const raw = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(raw) as { tasks?: TaskItem[] };
    return Array.isArray(parsed.tasks) ? parsed.tasks : [];
  } catch {
    return [];
  }
}

async function writeTasks(workspaceDir: string, tasks: TaskItem[]): Promise<void> {
  const file = await getTasksFile(workspaceDir);
  await fs.writeFile(file, JSON.stringify({ tasks }, null, 2) + '\n', 'utf8');
}

export const taskCreateTool: ToolDefinition = {
  name: 'task_create',
  description: 'Create a new structured task stored locally in .claw-ops/tasks.json.',
  category: 'tasks',
  requiresConfirmation: true,
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short task title.' },
      description: { type: 'string', description: 'Optional detailed description.' },
      priority: {
        type: 'string',
        enum: ['low', 'medium', 'high', 'urgent'],
        description: 'Task priority level.',
      },
      dueDate: { type: 'string', description: 'Optional due date (YYYY-MM-DD).' },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional list of tags.',
      },
    },
    required: ['title'],
  },
  async execute(args, context) {
    const title = String(args.title ?? '').trim();
    if (!title) {
      return { ok: false, summary: 'Task title is required.', error: 'Missing title' };
    }

    const tasks = await readTasks(context.workspaceDir);
    const now = new Date().toISOString();
    const priority = (args.priority as TaskItem['priority']) ?? 'medium';
    const validPriority: TaskItem['priority'] = ['low', 'medium', 'high', 'urgent'].includes(priority)
      ? priority
      : 'medium';

    const newTask: TaskItem = {
      id: `task_${crypto.randomBytes(4).toString('hex')}`,
      title,
      description: String(args.description ?? '').trim(),
      priority: validPriority,
      status: 'todo',
      tags: Array.isArray(args.tags) ? args.tags.map((t) => String(t)) : [],
      dueDate: args.dueDate ? String(args.dueDate) : undefined,
      createdAt: now,
      updatedAt: now,
    };

    tasks.push(newTask);
    await writeTasks(context.workspaceDir, tasks);

    return {
      ok: true,
      data: newTask,
      summary: `Created task "${newTask.title}" (${newTask.id}, priority: ${newTask.priority}).`,
    };
  },
};

export const taskUpdateTool: ToolDefinition = {
  name: 'task_update',
  description: 'Update an existing task status, priority, title, or description.',
  category: 'tasks',
  requiresConfirmation: true,
  parameters: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Task ID (e.g. task_a1b2c3d4).' },
      status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      title: { type: 'string' },
      description: { type: 'string' },
    },
    required: ['id'],
  },
  async execute(args, context) {
    const id = String(args.id ?? '').trim();
    const tasks = await readTasks(context.workspaceDir);
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) {
      return { ok: false, summary: `Task "${id}" not found.`, error: 'Not found' };
    }

    const target = tasks[idx];
    if (args.status && ['todo', 'in_progress', 'done'].includes(String(args.status))) {
      target.status = args.status as TaskItem['status'];
    }
    if (args.priority && ['low', 'medium', 'high', 'urgent'].includes(String(args.priority))) {
      target.priority = args.priority as TaskItem['priority'];
    }
    if (args.title) target.title = String(args.title).trim();
    if (args.description !== undefined) target.description = String(args.description).trim();
    target.updatedAt = new Date().toISOString();

    await writeTasks(context.workspaceDir, tasks);

    return {
      ok: true,
      data: target,
      summary: `Updated task "${target.title}" (${target.id}) -> status: ${target.status}, priority: ${target.priority}.`,
    };
  },
};

export const taskListTool: ToolDefinition = {
  name: 'task_list',
  description: 'List local tasks, optionally filtered by status or priority.',
  category: 'tasks',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
    },
  },
  async execute(args, context) {
    let tasks = await readTasks(context.workspaceDir);
    if (args.status) {
      tasks = tasks.filter((t) => t.status === args.status);
    }
    if (args.priority) {
      tasks = tasks.filter((t) => t.priority === args.priority);
    }
    return {
      ok: true,
      data: { tasks, count: tasks.length },
      summary: `Listed ${tasks.length} task(s).`,
    };
  },
};

export const taskPrioritizeTool: ToolDefinition = {
  name: 'task_prioritize',
  description:
    'Sort and prioritize pending tasks by urgency, priority level, and due date.',
  category: 'tasks',
  requiresConfirmation: true,
  parameters: {
    type: 'object',
    properties: {
      promoteId: {
        type: 'string',
        description: 'Optional task ID to promote to urgent priority.',
      },
    },
  },
  async execute(args, context) {
    const tasks = await readTasks(context.workspaceDir);
    if (args.promoteId) {
      const target = tasks.find((t) => t.id === String(args.promoteId));
      if (target) {
        target.priority = 'urgent';
        target.updatedAt = new Date().toISOString();
      }
    }

    tasks.sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });

    await writeTasks(context.workspaceDir, tasks);

    const openTasks = tasks.filter((t) => t.status !== 'done');
    return {
      ok: true,
      data: { prioritized: tasks, openCount: openTasks.length },
      summary: `Prioritized ${tasks.length} task(s) (${openTasks.length} open). Top priority: ${openTasks[0]?.title ?? 'none'}.`,
    };
  },
};

export const noteSaveTool: ToolDefinition = {
  name: 'note_save',
  description: 'Save a structured Markdown note locally inside .claw-ops/notes/.',
  category: 'tasks',
  requiresConfirmation: true,
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Note title.' },
      content: { type: 'string', description: 'Markdown body content.' },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional tags.',
      },
    },
    required: ['title', 'content'],
  },
  async execute(args, context) {
    const title = String(args.title ?? '').trim();
    const content = String(args.content ?? '').trim();
    if (!title || !content) {
      return { ok: false, summary: 'Both title and content are required.', error: 'Invalid input' };
    }

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'note';
    const id = `note_${crypto.randomBytes(3).toString('hex')}`;
    const filename = `${slug}-${id}.md`;
    const relPath = path.join('.claw-ops', 'notes', filename);
    const safePath = await resolveSafePath(context.workspaceDir, relPath);
    await fs.mkdir(path.dirname(safePath), { recursive: true });

    const tags = Array.isArray(args.tags) ? args.tags.map((t) => String(t)) : [];
    const now = new Date().toISOString();
    const markdown = `---\nid: ${id}\ntitle: "${title.replace(/"/g, '\\"')}"\ntags: [${tags.join(', ')}]\ncreatedAt: ${now}\n---\n\n# ${title}\n\n${content}\n`;

    await fs.writeFile(safePath, markdown, 'utf8');

    const note: NoteItem = {
      id,
      title,
      content,
      tags,
      filePath: relPath,
      createdAt: now,
      updatedAt: now,
    };

    return {
      ok: true,
      data: note,
      summary: `Saved note "${title}" to ${relPath}.`,
    };
  },
};
