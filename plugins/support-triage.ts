import type { ToolDefinition } from '../src/types/index.js';

const supportTriageTool: ToolDefinition = {
  name: 'support_triage',
  description:
    'Classify an incoming customer support message into category, urgency, and SLA response recommendation.',
  category: 'plugin',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      message: {
        type: 'string',
        description: 'Customer support ticket or message text.',
      },
    },
    required: ['message'],
  },
  async execute(args) {
    const message = String(args.message ?? '').trim();
    if (!message) {
      return { ok: false, summary: 'Support message cannot be empty.', error: 'Empty message' };
    }

    const lower = message.toLowerCase();
    let category = 'general';
    if (/(refund|invoice|charge|billing|payment|退款|发票|扣费)/.test(lower)) category = 'billing';
    else if (/(crash|error|500|outage|down|bug|报错|崩溃|故障)/.test(lower)) category = 'technical_incident';
    else if (/(login|password|sso|2fa|account|登录|密码|账号)/.test(lower)) category = 'account_access';

    let urgency: 'low' | 'medium' | 'high' | 'urgent' = 'medium';
    if (/(outage|down|production|urgent|asap|data loss|紧急|瘫痪|宕机)/.test(lower)) {
      urgency = 'urgent';
    } else if (/(cannot|blocked|failed|refund|无法|失败)/.test(lower)) {
      urgency = 'high';
    } else if (/(question|how to|feature|咨询|请问)/.test(lower)) {
      urgency = 'low';
    }

    const slaHours = urgency === 'urgent' ? 1 : urgency === 'high' ? 4 : urgency === 'medium' ? 12 : 24;

    return {
      ok: true,
      data: {
        category,
        urgency,
        slaHours,
        suggestedQueue: `queue-${category}`,
      },
      summary: `Triaged ticket as [${category}] with ${urgency.toUpperCase()} urgency (SLA: ${slaHours}h).`,
    };
  },
};

export default supportTriageTool;
