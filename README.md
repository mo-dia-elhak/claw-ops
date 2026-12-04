# claw-ops — 本地隐私优先的模块化 AI Agent 与任务助手

`claw-ops` 是一款使用 **TypeScript** 编写、面向 **Node.js 20+** 的本地化、零外部运行时依赖（Zero Runtime Dependencies）、可扩展 AI Agent 与个人/团队任务助手。它内置轻量级本地 Web 控制台与命令行工具（CLI），支持自带 API 密钥（BYOK）接入 OpenAI、DeepSeek、通义千问（Qwen）、Moonshot（Kimi）及 Ollama 本地大模型，同时支持**无需任何 API Key 的确定性离线工具模式**。

- **仓库地址**：https://github.com/mo-dia-elhak/claw-ops
- **作者 / 许可方**：Mohammed Dia Elhak（`dia.elhak@engineer.com`）
- **开源/商业许可**：Business Source License 1.1（BSL 1.1，变更日期 `2030-12-02`，变更许可证 `MIT`）

---

## 核心特性

1. **零外部运行时依赖，开箱即用**
   - 仅使用 Node.js 内置标准库（`node:fs/promises`、`node:path`、`node:http`、`node:crypto`、`node:util`、`node:test`、`fetch`），无需安装庞大的第三方依赖包，在离线或内网环境下即可直接编译、运行和测试。
2. **模块化 ReAct / 工具调用执行引擎（`src/agent/`）**
   - 支持多步工具调用循环、滑动窗口对话记忆、步数与 Token 预算限制，以及敏感操作的人工确认机制。
   - **确定性离线工具模式（Offline Tool-Mode）**：未配置 LLM API Key 时自动启用，可直接通过自然语言或 `/tool` 指令完成文件检索、任务管理、文档字段提取与插件执行。
3. **内置实用工具集（`src/tools/`）**
   - **工作区文件读写与检索**：安全列出、读取、关键词搜索、结构化摘要 `.txt`、`.md`、`.json`、`.csv`、`.html` 文件。
   - **智能任务与笔记管理**：在本地 `.claw-ops/tasks.json` 与 `.claw-ops/notes/` 中创建、更新、筛选、按优先级排序任务，并保存带 YAML Frontmatter 的 Markdown 笔记。
   - **文档字段提取与表格格式化**：从原始文本或工作区文件中自动提取邮箱、URL、日期、金额、键值对和待办事项，并格式化为 Markdown 表格、CSV 或 JSON。
4. **可扩展插件系统（`plugins/`）**
   - 支持将自定义 TypeScript / JavaScript 工具直接放入 `plugins/` 目录自动加载。
   - 内置三大业务示例插件：电商商品目录查询（`ecommerce-catalog.ts`）、客服工单智能分诊（`support-triage.ts`）、运营报告生成器（`report-generator.ts`）。
5. **本地 Web 控制台 + 完整 CLI（`src/ui/` & `src/cli.ts`）**
   - 基于 `node:http` 的单页响应式 Web Dashboard（无需 React/Webpack 构建），实时展示 Agent 执行步骤、工作区文件预览、任务列表、审计日志及模型配置面板。
   - 完整 CLI 命令：`claw-ops init`、`claw-ops run`、`claw-ops chat`、`claw-ops ui`。
6. **企业级安全护栏与成本控制（`src/security/`）**
   - **严格工作区路径沙箱**：通过 `realpath` 校验彻底阻断 `../` 目录穿越与符号链接逃逸。
   - **预算护栏**：限制单次运行最大步数（`maxSteps`）与 Token 上限（`maxTokensPerRun`）。
   - **全量 JSONL 审计日志**：在 `.claw-ops/audit.jsonl` 记录每次工具调用的参数（自动脱敏密钥）、确认状态、耗时与结果。

---

## 系统架构

```text
claw-ops/
├── src/
│   ├── agent/          # ReAct 循环、对话记忆、离线确定性规划器
│   ├── config/         # 工作区初始化与配置管理 (.claw-ops/config.json)
│   ├── llm/            # OpenAI 兼容协议客户端与多模型预设
│   ├── plugins/        # 动态插件加载与 Schema 校验
│   ├── security/       # 路径沙箱、Token/步数预算、JSONL 审计日志
│   ├── tools/          # 文件系统、任务笔记、文档提取内置工具
│   ├── ui/             # node:http 本地 Web 控制台与 REST API
│   ├── cli.ts          # CLI 入口 (init / run / chat / ui)
│   └── index.ts        # 库导出入口
├── plugins/            # 内置业务插件 (电商目录 / 客服分诊 / 报告生成)
├── examples/           # 示例工作区文件与自定义插件模板
├── test/               # 基于 node:test 与 node:assert 的单元与集成测试
└── .github/workflows/  # GitHub Actions CI (Node.js 20 & 22)
```

---

## 快速开始

### 环境要求

- **Node.js >= 20.0.0**（推荐 Node 20 LTS 或 Node 22 LTS）
- 无需安装第三方 npm 包即可离线编译与测试

### 编译与测试

```bash
# 1. 编译 TypeScript 到 dist/
npm run build

# 2. 运行全部单元测试与集成测试
npm test
```

### 初始化工作区与运行示例

```bash
# 初始化当前目录或指定工作区
node dist/src/cli.js init --workspace ./my-workspace

# 使用示例工作区运行离线任务
node dist/src/cli.js run "list files" --workspace ./examples/workspace
node dist/src/cli.js run "summarize q4-report.md" --workspace ./examples/workspace
node dist/src/cli.js run "extract meeting-notes.txt" --workspace ./examples/workspace

# 创建并排序任务（-y 自动确认敏感写入操作）
node dist/src/cli.js run "add task 完成Q1预算审批 high" -w ./my-workspace -y
node dist/src/cli.js run "prioritize tasks" -w ./my-workspace -y
```

### 启动交互式终端与 Web 控制台

```bash
# 启动交互式终端对话
node dist/src/cli.js chat --workspace ./examples/workspace

# 启动本地 Web 控制台（默认地址 http://127.0.0.1:3777）
node dist/src/cli.js ui --workspace ./examples/workspace --port 3777
```

---

## 模型接入配置示例（BYOK 与本地模型）

`claw-ops` 支持通过环境变量、CLI 参数、`Web UI 设置面板` 或 `.claw-ops/config.json` 配置任意兼容 OpenAI Chat Completions 协议的模型服务。

### 1. DeepSeek（深度求索）

```bash
export CLAW_OPS_PROVIDER=deepseek
export DEEPSEEK_API_KEY="sk-your-deepseek-key"
export CLAW_OPS_MODEL=deepseek-chat
node dist/src/cli.js chat -w ./examples/workspace
```

### 2. 通义千问 Qwen（阿里云 DashScope 兼容模式）

```bash
export CLAW_OPS_PROVIDER=qwen
export QWEN_API_KEY="sk-your-dashscope-key"
export CLAW_OPS_MODEL=qwen-plus
node dist/src/cli.js chat -w ./examples/workspace
```

### 3. Moonshot / Kimi

```bash
export CLAW_OPS_PROVIDER=moonshot
export MOONSHOT_API_KEY="sk-your-moonshot-key"
export CLAW_OPS_MODEL=moonshot-v1-8k
node dist/src/cli.js chat -w ./examples/workspace
```

### 4. Ollama 本地大模型（完全离线私有化）

```bash
export CLAW_OPS_PROVIDER=ollama
export CLAW_OPS_MODEL="qwen2.5:7b"
# 默认请求 http://127.0.0.1:11434/v1，无需 API Key
node dist/src/cli.js ui -w ./examples/workspace
```

### 5. OpenAI

```bash
export CLAW_OPS_PROVIDER=openai
export OPENAI_API_KEY="sk-your-openai-key"
export CLAW_OPS_MODEL=gpt-4o-mini
```

### 6. 无 API Key 离线工具模式

不设置任何 API Key 时，默认启用 `offline` 模式，支持直接执行文件列出/读取/搜索/摘要、任务增删改查排序、文档字段提取以及自定义插件调用（亦可使用 `/tool <tool_name> {"key":"value"}` 精确触发任意工具）。

---

## 自定义插件开发指南

只需在 `plugins/` 目录下新建一个 `.ts`（随后运行 `npm run build`）或 `.js`/`.mjs` 文件并默认导出一个 `ToolDefinition` 对象即可：

```ts
import type { ToolDefinition } from '../src/types/index.js';

const myPlugin: ToolDefinition = {
  name: 'invoice_check',
  description: '校验本地发票编号格式与状态',
  category: 'plugin',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      invoiceId: { type: 'string', description: '发票编号' },
    },
    required: ['invoiceId'],
  },
  async execute(args) {
    const id = String(args.invoiceId ?? '');
    return {
      ok: true,
      data: { invoiceId: id, valid: /^INV-\d{4,}$/.test(id) },
      summary: `已完成发票 ${id} 校验`,
    };
  },
};

export default myPlugin;
```

更多示例请参考 `plugins/` 目录及 `examples/custom-plugin-template.ts`。

---

## 商业许可与联系方式

本项目采用 **Business Source License 1.1（BSL 1.1）** 授权，详情请参阅 [LICENSE](./LICENSE)：

- **许可方（Licensor）**：Mohammed Dia Elhak
- **联系邮箱**：`dia.elhak@engineer.com`
- **变更日期（Change Date）**：`2030-12-02`
- **变更许可证（Change License）**：`MIT`
- **安全漏洞披露**：请参阅 [SECURITY.md](./SECURITY.md)

个人学习、内部研发与测试可免费使用；若需在商业生产环境部署或提供商业 SaaS 服务，请联系 `dia.elhak@engineer.com` 获取商业授权。
