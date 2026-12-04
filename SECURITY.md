# 安全政策（Security Policy）

## 支持的版本（Supported Versions）

目前以下版本的 `claw-ops` 享有安全更新与漏洞修复支持：

| 版本 | 支持状态 |
| --- | --- |
| 1.0.x | 全面支持（安全补丁与维护） |
| < 1.0.0 | 不再支持 |

## 内置安全护栏设计

`claw-ops` 在设计上遵循“本地优先、最小权限、可审计”的原则，内置以下安全防护机制：

1. **工作区路径沙箱（Path Sandboxing）**：
   所有文件读取、搜索与写入操作均通过 `resolveSafePath` 进行规范化与 `realpath` 校验，严格限制在指定工作区目录内部，防止 `../` 目录穿越与符号链接逃逸攻击。
2. **文件扩展名白名单**：
   默认仅允许读写 `.txt`、`.md`、`.json`、`.csv`、`.html` 等安全文本格式，阻止访问二进制或可执行脚本文件。
3. **敏感操作人工确认**：
   修改任务、保存笔记、生成报告文件等具有副作用的工具均标记为 `requiresConfirmation: true`，在 CLI 交互模式和自动化运行中默认需要用户明确确认（除非显式传入 `--yes`）。
4. **运行预算控制（Budget Guardrails）**：
   每次 Agent 运行均强制限制最大步数（`maxSteps`）与 Token 上限（`maxTokensPerRun`），防止死循环或异常调用导致费用失控。
5. **全量审计日志与密钥脱敏**：
   每次工具调用均写入本地 `.claw-ops/audit.jsonl`，并自动对 `apiKey`、`token`、`secret`、`password` 等敏感字段进行脱敏处理。

## 漏洞报告流程（Reporting a Vulnerability）

如果您在 `claw-ops` 中发现任何安全漏洞（包括但不限于沙箱绕过、插件加载注入、Web UI 跨站漏洞或敏感信息泄露），请**不要**在公开的 GitHub Issues 中直接披露漏洞细节。

请通过以下方式私下联系项目安全维护团队：

- **安全联系邮箱**：`dia.elhak@engineer.com`
- **项目维护者**：Mohammed Dia Elhak
- **项目仓库**：https://github.com/mo-dia-elhak/claw-ops

请在邮件中尽量包含以下信息：
- 漏洞类型与受影响的模块/文件路径
- 复现步骤或最小复现脚本（PoC）
- 潜在安全影响评估与建议修复方案（如有）

我们承诺在收到报告后的 **48 小时内** 确认受理，并在完成验证与修复后第一时间向您同步进展。
