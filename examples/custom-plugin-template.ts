import type { ToolDefinition } from '../src/types/index.js';

/**
 * Custom Plugin Template for claw-ops.
 * Drop your `.ts` (then run `npm run build`) or `.js`/`.mjs` file into `plugins/`.
 */
const helloPlugin: ToolDefinition = {
  name: 'hello_plugin',
  description: 'Return a friendly greeting for a given name.',
  category: 'plugin',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Recipient name.' },
    },
    required: ['name'],
  },
  async execute(args) {
    const name = String(args.name ?? 'World');
    return {
      ok: true,
      data: { greeting: `Hello, ${name}!` },
      summary: `Greeted ${name}.`,
    };
  },
};

export default helloPlugin;
