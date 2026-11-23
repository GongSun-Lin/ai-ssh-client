import type { AgentId, ServerConfig } from "../types";

function serverContext(server?: ServerConfig): string {
  if (!server) return "当前未选择服务器";
  return `**${server.name}** · ${server.username}@${server.host}:${server.port}`;
}

function diskAnswer(server?: ServerConfig): string {
  return [
    `已结合 ${serverContext(server)} 整理了一套只读排查步骤：`,
    "",
    "1. 先确认整体使用率，低于 80% 通常还有缓冲。",
    "2. 再定位增长最快的目录与单个大文件。",
    "3. 最后检查 logrotate，避免日志再次失控。",
    "",
    "```bash",
    "df -h",
    "sudo du -xh /var/log --max-depth=1 2>/dev/null | sort -rh | head -10",
    "sudo find /var/log -type f -size +200M -printf '%s\\t%p\\n' | sort -nr | head",
    "```",
    "",
    "如果确认是应用日志持续增长，可以优先配置轮转，而不是直接删除文件。临时清空单个文件不会释放句柄：",
    "",
    "```bash",
    "sudo truncate -s 0 /var/log/nginx/access.log",
    "sudo logrotate -f /etc/logrotate.d/nginx",
    "```",
    "",
    "完成只读检查后把 `df -h` 和目录排行贴给我，我可以继续帮你判断该清理哪一层。",
  ].join("\n");
}

function incidentAnswer(server?: ServerConfig): string {
  return [
    `502 通常不是 Nginx 本身的问题，而是上游服务不可达或超时。基于 ${serverContext(server)}，建议按这个顺序排查：`,
    "",
    "1. 看 Nginx 错误日志里的 `connect() failed` 或 `upstream timed out`。",
    "2. 确认上游端口仍在监听。",
    "3. 用 curl 直接打上游健康检查，绕过反向代理。",
    "",
    "```bash",
    "sudo tail -n 200 /var/log/nginx/error.log",
    "ss -ltnp | grep -E ':(80|443|8080)'",
    "curl -I --max-time 5 http://127.0.0.1:8080/health",
    "```",
    "",
    "如果日志里出现 `Connection refused`，优先检查上游进程；如果是 `timed out`，再去看应用线程池、数据库连接和 GC 情况。",
  ].join("\n");
}

function backupAnswer(server?: ServerConfig): string {
  return [
    `可以为 ${serverContext(server)} 采用「应用快照 + 增量归档」两层策略：`,
    "",
    "```bash",
    "mkdir -p /data/backups",
    "tar -czf /data/backups/app-$(date +%F-%H%M).tar.gz -C /opt/app .",
    "find /data/backups -type f -name '*.tar.gz' -mtime +7 -delete",
    "sha256sum /data/backups/app-*.tar.gz | tail -1",
    "```",
    "",
    "建议配合这三个护栏：",
    "- 备份文件写到独立磁盘或对象存储，不要和源数据同盘。",
    "- 每次备份后做一次校验，避免归档损坏。",
    "- 至少每季度做一次恢复演练，恢复流程比备份命令更值得验证。",
  ].join("\n");
}

function connectionAnswer(server?: ServerConfig): string {
  return [
    `按「网络 → 端口 → 认证 → 服务端策略」的顺序排查 SSH 连接最有效。${server ? `以 ${serverContext(server)} 为例：` : ""}`,
    "",
    "```bash",
    server ? `nc -zv ${server.host} ${server.port}` : "nc -zv <host> 22",
    server ? `ssh -vvv ${server.username}@${server.host} -p ${server.port}` : "ssh -vvv <user>@<host>",
    "```",
    "",
    "几个高频原因：",
    "1. 安全组或防火墙没有放行对应端口。",
    "2. 私钥权限过宽，`chmod 600` 后再试。",
    "3. 服务端 `MaxStartups` 或 `AllowUsers` 限制了来源。",
    "4. 中间跳板机关闭了 TCP 转发。",
    "",
    "把 `ssh -vvv` 最后 20 行发给我，我可以直接帮你定位卡在哪一步。",
  ].join("\n");
}

function deploymentAnswer(server?: ServerConfig): string {
  return [
    `部署前先锁定回滚路径。针对 ${serverContext(server)} 我会这样组织一次可回滚发布：`,
    "",
    "```bash",
    "cd /opt/app",
    "git rev-parse --short HEAD > .last-good-revision",
    "docker compose pull",
    "docker compose up -d --remove-orphans",
    "docker compose ps",
    "curl -fsS http://127.0.0.1:8080/health",
    "```",
    "",
    "关键检查点：",
    "- 发布前记录当前版本与镜像 digest。",
    "- 健康检查失败时自动回退，不依赖人工记命令。",
    "- 数据库变更单独走迁移流程，确保向前兼容一个版本。",
  ].join("\n");
}

function codeAnswer(server?: ServerConfig): string {
  return [
    `当前是代码助手模式。${server ? `可以把 ${server.name} 上的报错、脚本或配置直接贴进来，我会结合实际上下文分析。` : "可以贴出代码、脚本或报错信息。"}`,
    "",
    "比如下面这个带失败保护的部署片段：",
    "",
    "```bash",
    "set -euo pipefail",
    "",
    "APP_DIR=/opt/app",
    "cd \"$APP_DIR\"",
    "PREV=$(git rev-parse --short HEAD)",
    "echo \"rolling back to $PREV on failure\"",
    "",
    "if ! ./scripts/healthcheck.sh; then",
    "  git checkout \"$PREV\" -- .",
    "  docker compose up -d",
    "  exit 1",
    "fi",
    "```",
    "",
    "如果你有具体代码，我会重点检查：错误处理、幂等性、超时与回滚边界。",
  ].join("\n");
}

function generalAnswer(server?: ServerConfig, prompt = ""): string {
  return [
    `收到。${server ? `当前上下文是 ${serverContext(server)}。` : ""}我会先拆解问题，再给出可以落地执行的方案。`,
    "",
    "建议这样推进：",
    "1. 明确期望结果和可接受的影响范围。",
    "2. 收集最小必要的现状信息，避免直接改动生产环境。",
    "3. 先执行只读检查，再给出带回滚路径的操作。",
    "",
    prompt.length > 18 ? `针对你提到的「${prompt.slice(0, 18)}…」，如果需要具体命令，可以直接告诉我目标环境与操作系统。` : "如果需要具体命令，告诉我目标环境与操作系统即可。",
  ].join("\n");
}

export function buildAssistantReply(
  prompt: string,
  agent: AgentId,
  server?: ServerConfig,
): string {
  const text = prompt.toLowerCase();

  if (agent === "code") return codeAnswer(server);

  if (/(磁盘|空间不足|空间满了|df -h|du -|日志增长|日志占用|磁盘满|满了)/.test(text)) {
    return diskAnswer(server);
  }
  if (/(502|504|nginx|网关|error\.log|报错|故障)/.test(text)) return incidentAnswer(server);
  if (/(备份|backup|归档|tar|恢复)/.test(text)) return backupAnswer(server);
  if (/(ssh|连接|端口|port|握手|timeout|超时)/.test(text)) return connectionAnswer(server);
  if (/(部署|发布|deploy|上线|回滚|rollback)/.test(text)) return deploymentAnswer(server);
  if (agent === "ops" && /(服务器|主机|负载|cpu|内存|进程)/.test(text)) {
    return [
      `先对 ${serverContext(server)} 做一次低风险体检：`,
      "",
      "```bash",
      "uptime",
      "free -h",
      "df -h /",
      "ps aux --sort=-%cpu | head -8",
      "```",
      "",
      "重点看 load average 是否持续高于核数、可用内存是否被缓存挤占、以及是否有单个进程长期占满 CPU。把输出贴给我，我会继续给出下一步。",
    ].join("\n");
  }

  return generalAnswer(server, prompt);
}
