import type {
  AgentId,
  AgentInfo,
  ChatMessage,
  Conversation,
  FileNode,
  ServerConfig,
  TerminalLine,
  TerminalSession,
} from "./types";
import { uid } from "./lib/utils";
import { homeDir, simulateCommand } from "./lib/terminal";

export const AGENTS: AgentInfo[] = [
  {
    id: "ops",
    name: "运维助手",
    short: "OPS",
    description: "服务器诊断、部署与日常运维",
  },
  {
    id: "code",
    name: "代码助手",
    short: "DEV",
    description: "阅读代码、编写 Shell 与配置文件",
  },
  {
    id: "general",
    name: "通用问答",
    short: "ASK",
    description: "通用技术问题与快速答疑",
  },
];

export function getAgent(agentId: AgentId): AgentInfo {
  return AGENTS.find((agent) => agent.id === agentId) ?? AGENTS[0];
}

export const ACCENT_COLORS = [
  "#4ec9b0",
  "#569cd6",
  "#c586c0",
  "#d7ba7d",
  "#ce9178",
  "#9cdcfe",
];

export const SERVER_GROUPS = ["生产环境", "预发布", "开发环境", "边缘节点"];

export const SEED_SERVERS: ServerConfig[] = [
  {
    id: "srv_prod_web_01",
    name: "prod-web-01",
    group: "生产环境",
    host: "10.24.8.11",
    port: 22,
    username: "deploy",
    authType: "key",
    password: "",
    privateKeyPath: "~/.ssh/id_ed25519",
    color: "#4ec9b0",
  },
  {
    id: "srv_prod_db_01",
    name: "prod-db-01",
    group: "生产环境",
    host: "10.24.8.21",
    port: 22,
    username: "dba",
    authType: "password",
    password: "demo-db-pass",
    privateKeyPath: "",
    color: "#d7ba7d",
  },
  {
    id: "srv_staging_api",
    name: "staging-api",
    group: "预发布",
    host: "10.24.16.32",
    port: 2222,
    username: "deploy",
    authType: "key",
    password: "",
    privateKeyPath: "~/.ssh/staging_ed25519",
    color: "#569cd6",
  },
  {
    id: "srv_dev_sandbox",
    name: "dev-sandbox",
    group: "开发环境",
    host: "192.168.56.10",
    port: 22,
    username: "dev",
    authType: "password",
    password: "demo-dev-pass",
    privateKeyPath: "",
    color: "#c586c0",
  },
  {
    id: "srv_edge_hk_01",
    name: "edge-hk-01",
    group: "边缘节点",
    host: "47.243.18.42",
    port: 22022,
    username: "ubuntu",
    authType: "key",
    password: "",
    privateKeyPath: "~/.ssh/edge_hk",
    color: "#ce9178",
  },
];

function greetingContent(agentId: AgentId, server?: ServerConfig): string {
  const agent = getAgent(agentId);
  const role =
    agentId === "ops"
      ? "我可以帮你排查故障、生成命令，或解释服务器日志。"
      : agentId === "code"
        ? "可以把代码、脚本或配置贴给我，我会结合当前环境分析。"
        : "可以问我任何技术问题，我会尽量给出清晰的思路。";
  const context = server
    ? `当前上下文：**${server.name}**（${server.username}@${server.host}:${server.port}）。`
    : "连接服务器后，我会自动带入主机上下文。";
  return `你好，我是 Wali AI · ${agent.name}。${context}\n\n${role}`;
}

export function createConversation(agentId: AgentId, server?: ServerConfig): Conversation {
  const now = Date.now();
  const greeting: ChatMessage = {
    id: uid("msg"),
    role: "assistant",
    agent: agentId,
    createdAt: now,
    content: greetingContent(agentId, server),
  };
  return {
    id: uid("conv"),
    title: "新的对话",
    agent: agentId,
    createdAt: now,
    updatedAt: now,
    messages: [greeting],
  };
}

export function createSeedConversation(server?: ServerConfig): Conversation {
  const now = Date.now();
  const agent: AgentId = "ops";
  const intro = greetingContent(agent, server);
  const messages: ChatMessage[] = [
    {
      id: uid("msg"),
      role: "assistant",
      agent,
      createdAt: now - 6 * 60 * 1000,
      content: intro,
    },
    {
      id: uid("msg"),
      role: "user",
      agent,
      createdAt: now - 5 * 60 * 1000,
      content: "帮我看看磁盘占用，最近 /var/log 涨得很快。",
    },
    {
      id: uid("msg"),
      role: "assistant",
      agent,
      createdAt: now - 4 * 60 * 1000,
      content: [
        "先确认磁盘和日志目录的实际情况，再定位增长最快的文件：",
        "",
        "```bash",
        "df -h /",
        "sudo du -xh /var/log --max-depth=1 | sort -rh | head -10",
        "```",
        "",
        "如果确认是应用日志，可以临时截断单个文件而不删除句柄：",
        "",
        "```bash",
        "sudo truncate -s 0 /var/log/nginx/access.log",
        "```",
        "",
        "别忘了顺手检查 `/etc/logrotate.d/nginx`，否则明天还会再满一次。",
      ].join("\n"),
    },
  ];
  return {
    id: uid("conv"),
    title: "排查日志磁盘占用",
    agent,
    createdAt: now - 6 * 60 * 1000,
    updatedAt: now - 4 * 60 * 1000,
    messages,
  };
}

function toLines(command: string, server: ServerConfig, cwd: string): TerminalLine[] {
  const result = simulateCommand(command, server, cwd);
  return [
    { id: uid("line"), kind: "command", text: command, cwd },
    ...result.lines.map((line) => ({ id: uid("line"), kind: line.kind, text: line.text })),
  ];
}

export function buildFileTree(server?: ServerConfig): FileNode[] {
  const rootName = server?.name ?? "workspace";
  return [
    {
      id: "node-app",
      name: "app",
      type: "folder",
      children: [
        {
          id: "node-dist",
          name: "dist",
          type: "folder",
          children: [
            { id: "node-dist-assets", name: "assets", type: "folder", children: [] },
            { id: "node-dist-index", name: "index.html", type: "file", size: "1.2 KB" },
          ],
        },
        {
          id: "node-src",
          name: "src",
          type: "folder",
          children: [
            {
              id: "node-components",
              name: "components",
              type: "folder",
              children: [
                { id: "node-app-tsx", name: "App.tsx", type: "file", size: "8.4 KB" },
                { id: "node-main-tsx", name: "main.tsx", type: "file", size: "412 B" },
              ],
            },
            { id: "node-styles", name: "styles.css", type: "file", size: "24.8 KB" },
            { id: "node-package", name: "package.json", type: "file", size: "1.1 KB" },
          ],
        },
        {
          id: "node-scripts",
          name: "scripts",
          type: "folder",
          children: [
            { id: "node-deploy", name: "deploy.sh", type: "file", size: "2.6 KB" },
            { id: "node-health", name: "healthcheck.sh", type: "file", size: "884 B" },
          ],
        },
        {
          id: "node-config",
          name: "config",
          type: "folder",
          children: [
            { id: "node-nginx", name: "nginx.conf", type: "file", size: "3.2 KB" },
            { id: "node-env", name: ".env.production", type: "file", size: "612 B" },
          ],
        },
        { id: "node-readme", name: "README.md", type: "file", size: "2.4 KB" },
      ],
    },
    {
      id: "node-backups",
      name: "backups",
      type: "folder",
      children: [
        { id: "node-backup-1", name: "app-2026-11-22.tar.gz", type: "file", size: "128 MB" },
        { id: "node-backup-2", name: "app-2026-11-15.tar.gz", type: "file", size: "126 MB" },
      ],
    },
    {
      id: "node-logs",
      name: "logs",
      type: "folder",
      children: [
        { id: "node-access", name: "access.log", type: "file", size: "18.4 MB" },
        { id: "node-error", name: "error.log", type: "file", size: "2.1 MB" },
      ],
    },
    {
      id: "node-edge",
      name: `${rootName}.deploy.yml`,
      type: "file",
      size: "1.8 KB",
    },
  ];
}

export function createDemoSession(server: ServerConfig): TerminalSession {
  const cwd = homeDir(server);
  const startedAt = Date.now() - 11 * 60 * 1000;
  const welcome: TerminalLine[] = [
    {
      id: uid("line"),
      kind: "system",
      text: `已通过 SSH 建立到 ${server.name} 的演示连接（${server.username}@${server.host}:${server.port}）。`,
    },
    {
      id: uid("line"),
      kind: "success",
      text: "Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)",
    },
    {
      id: uid("line"),
      kind: "system",
      text: "Last login: Mon Nov 23 09:12:44 2026 from 10.24.0.8",
    },
    {
      id: uid("line"),
      kind: "system",
      text: "提示：这是界面预览，命令在本地模拟执行，不会发起真实网络连接。",
    },
    ...toLines("df -h", server, cwd),
  ];
  return {
    id: uid("term"),
    serverId: server.id,
    status: "connected",
    cwd,
    startedAt,
    lines: welcome,
  };
}
