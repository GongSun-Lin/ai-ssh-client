import type { ServerConfig, TerminalLineKind } from "../types";

export interface SimulatedLine {
  kind: TerminalLineKind;
  text: string;
}

export interface CommandResult {
  lines: SimulatedLine[];
  cwd: string;
  close?: boolean;
}

const out = (text: string, kind: TerminalLineKind = "output"): SimulatedLine => ({ text, kind });

export function homeDir(server: ServerConfig): string {
  return server.username === "root" ? "/root" : `/home/${server.username}`;
}

export function displayCwd(server: ServerConfig, cwd: string): string {
  const home = homeDir(server);
  if (cwd === home) return "~";
  if (cwd.startsWith(`${home}/`)) return `~${cwd.slice(home.length)}`;
  return cwd;
}

function normalizePath(path: string): string {
  const stack: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return `/${stack.join("/")}`;
}

function resolvePath(server: ServerConfig, cwd: string, target: string): string {
  const home = homeDir(server);
  if (target === "~") return home;
  if (target.startsWith("~/")) return normalizePath(`${home}/${target.slice(2)}`);
  if (target.startsWith("/")) return normalizePath(target);
  return normalizePath(`${cwd}/${target}`);
}

interface Entry {
  name: string;
  dir: boolean;
  size: string;
}

function entriesFor(server: ServerConfig, cwd: string): Entry[] {
  const home = homeDir(server);
  if (cwd === "/") {
    return ["bin", "boot", "dev", "etc", "home", "lib", "lib64", "opt", "proc", "root", "run", "sbin", "srv", "sys", "tmp", "usr", "var"].map(
      (name) => ({ name, dir: true, size: "4.0K" }),
    );
  }
  if (cwd === home) {
    return [
      { name: "app", dir: true, size: "4.0K" },
      { name: "backups", dir: true, size: "4.0K" },
      { name: "scripts", dir: true, size: "4.0K" },
      { name: ".bashrc", dir: false, size: "3.1K" },
      { name: "docker-compose.yml", dir: false, size: "1.8K" },
      { name: "README.md", dir: false, size: "2.4K" },
    ];
  }
  if (cwd === "/var/log") {
    return [
      { name: "auth.log", dir: false, size: "1.2M" },
      { name: "journal", dir: true, size: "4.0K" },
      { name: "nginx", dir: true, size: "4.0K" },
      { name: "syslog", dir: false, size: "18M" },
      { name: "syslog.1", dir: false, size: "64M" },
    ];
  }
  if (cwd === "/opt") {
    return [
      { name: "app", dir: true, size: "4.0K" },
      { name: "backups", dir: true, size: "4.0K" },
      { name: "scripts", dir: true, size: "4.0K" },
    ];
  }
  if (cwd === "/opt/app") {
    return [
      { name: "dist", dir: true, size: "4.0K" },
      { name: "node_modules", dir: true, size: "4.0K" },
      { name: "scripts", dir: true, size: "4.0K" },
      { name: "Dockerfile", dir: false, size: "1.1K" },
      { name: "package.json", dir: false, size: "2.0K" },
      { name: "README.md", dir: false, size: "2.4K" },
    ];
  }
  return [
    { name: "deploy.sh", dir: false, size: "1.4K" },
    { name: "notes.txt", dir: false, size: "820" },
  ];
}

function listEntries(
  entries: Entry[],
  detailed: boolean,
  all: boolean,
  owner: string,
): SimulatedLine[] {
  const visible = all ? entries : entries.filter((entry) => !entry.name.startsWith("."));
  if (!detailed) {
    const names = visible.map((entry) => (entry.dir ? entry.name : entry.name));
    const chunks: string[] = [];
    for (let index = 0; index < names.length; index += 4) {
      chunks.push(names.slice(index, index + 4).join("  "));
    }
    return chunks.map((chunk) => out(chunk));
  }
  const lines = [out("total 48")];
  for (const entry of visible) {
    const permission = entry.dir ? "drwxr-xr-x" : "-rw-r--r--";
    const date = entry.dir ? "Nov 20 09:14" : "Nov 21 11:42";
    lines.push(
      out(`${permission} 1 ${owner.padEnd(8)} ${owner.padEnd(8)} 4096 ${date} ${entry.name}`),
    );
  }
  return lines;
}

function helpLines(): SimulatedLine[] {
  return [
    out("WaliSSH 演示终端 · 支持的命令", "system"),
    out("  help                      显示帮助"),
    out("  ls [-la]                  列出目录"),
    out("  cd <dir>                  切换目录"),
    out("  pwd / whoami / hostname   查看当前环境"),
    out("  uname -a / uptime / date  系统信息"),
    out("  df -h / free -h / ps aux  资源与进程"),
    out("  systemctl status <svc>    查看服务状态"),
    out("  docker ps                 查看容器"),
    out("  tail <file>               查看日志片段"),
    out("  cat <file> / echo <text>  查看文件与文本"),
    out("  clear / exit              清屏 / 断开连接"),
    out("提示：命令在本地模拟执行，不会连接真实主机。", "system"),
  ];
}

export function simulateCommand(
  raw: string,
  server: ServerConfig,
  cwd: string,
): CommandResult {
  const input = raw.trim();
  if (!input) return { lines: [], cwd };

  const parts = input.split(/\s+/);
  let head = parts[0];
  const args = parts.slice(1);
  let elevated = false;

  if (head === "sudo") {
    elevated = true;
    head = args.shift() ?? "";
    if (!head) {
      return { lines: [out("usage: sudo command", "error")], cwd };
    }
  }

  switch (head) {
    case "help":
      return { lines: helpLines(), cwd };

    case "pwd":
      return { lines: [out(cwd)], cwd };

    case "whoami":
      return { lines: [out(server.username)], cwd };

    case "hostname":
      return { lines: [out(server.name)], cwd };

    case "date":
      return { lines: [out(new Date().toString())], cwd };

    case "uname": {
      if (args.includes("-a")) {
        return {
          lines: [
            out(
              `Linux ${server.name} 6.8.0-45-generic #45-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`,
            ),
          ],
          cwd,
        };
      }
      return { lines: [out("Linux")], cwd };
    }

    case "uptime":
      return {
        lines: [
          out(
            ` ${new Date().toLocaleTimeString("en-GB")} up 14 days,  3:12,  1 user,  load average: 0.42, 0.37, 0.31`,
          ),
        ],
        cwd,
      };

    case "df":
      return {
        lines: [
          out("Filesystem      Size  Used Avail Use% Mounted on"),
          out("/dev/vda1        80G   52G   24G  69% /"),
          out("/dev/vdb1       200G  124G   66G  66% /data"),
          out("tmpfs           2.0G     0  2.0G   0% /dev/shm"),
        ],
        cwd,
      };

    case "free":
      return {
        lines: [
          out("               total        used        free      shared  buff/cache   available"),
          out("Mem:           7.8Gi       3.2Gi       1.1Gi       128Mi       3.5Gi       4.1Gi"),
          out("Swap:          2.0Gi       0.0Gi       2.0Gi"),
        ],
        cwd,
      };

    case "ps":
      return {
        lines: [
          out("USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND"),
          out("root         1  0.0  0.1 168192 11204 ?        Ss   09:12   0:04 /sbin/init"),
          out("root       812  0.1  0.4 892140 36812 ?        Ssl  09:12   0:12 /usr/bin/dockerd"),
          out("www-data  1420  2.4  1.8 1245208 142680 ?      Ssl  09:14   1:38 nginx: worker process"),
          out(`${server.username.padEnd(9)} 2210  0.0  0.1  12344  5240 ?   Ss   09:15   0:00 sshd: ${server.username} [priv]`),
        ],
        cwd,
      };

    case "ls": {
      const detailed = args.some((arg) => arg.startsWith("-") && arg.includes("l"));
      const all = args.some((arg) => arg.startsWith("-") && arg.includes("a"));
      const target = args.find((arg) => !arg.startsWith("-"));
      const listPath = target ? resolvePath(server, cwd, target) : cwd;
      const owner =
        listPath === "/" || listPath === "/var/log" || listPath === "/opt" ? "root" : server.username;
      return { lines: listEntries(entriesFor(server, listPath), detailed, all, owner), cwd };
    }

    case "cd": {
      const target = args[0] ?? "~";
      const next = resolvePath(server, cwd, target);
      return {
        lines: [out(`已切换到 ${next}`, "system")],
        cwd: next,
      };
    }

    case "echo":
      return { lines: [out(args.join(" "))], cwd };

    case "cat": {
      const target = args[0];
      if (!target) return { lines: [out("cat: missing operand", "error")], cwd };
      if (target.endsWith("os-release")) {
        return {
          lines: [
            out('PRETTY_NAME="Ubuntu 24.04.1 LTS"'),
            out('NAME="Ubuntu"'),
            out("VERSION_ID=\"24.04\""),
            out('VERSION_CODENAME="noble"'),
          ],
          cwd,
        };
      }
      if (target.endsWith("README.md")) {
        return {
          lines: [
            out(`# ${server.name}`),
            out(""),
            out("这是一个演示服务器的 README 文件。"),
            out("WaliSSH 界面预览中的终端命令均为本地模拟输出。"),
          ],
          cwd,
        };
      }
      if (target.endsWith(".bashrc")) {
        return {
          lines: [
            out(`# ~/.bashrc · ${server.username}`),
            out("export PS1='\\u@\\h:\\w\\$ '"),
            out("alias ll='ls -alF'"),
          ],
          cwd,
        };
      }
      return {
        lines: [out(`cat: ${target}: No such file or directory`, "error")],
        cwd,
      };
    }

    case "systemctl": {
      const service = args.filter((arg) => arg !== "status")[0] ?? "nginx";
      if (service === "docker") {
        return {
          lines: [
            out("● docker.service - Docker Application Container Engine"),
            out("     Loaded: loaded (/lib/systemd/system/docker.service; enabled; preset: enabled)"),
            out("     Active: active (running) since Fri 2026-11-20 09:12:44 UTC; 3 days ago"),
            out("   Main PID: 812 (dockerd)"),
            out("     Tasks: 24 (limit: 9418)"),
            out("     Memory: 108.2M"),
          ],
          cwd,
        };
      }
      return {
        lines: [
          out("● nginx.service - A high performance web server and a reverse proxy server"),
          out("     Loaded: loaded (/lib/systemd/system/nginx.service; enabled; preset: enabled)"),
          out("     Active: active (running) since Fri 2026-11-20 09:12:44 UTC; 3 days ago"),
          out("   Main PID: 1388 (nginx)"),
          out("     Tasks: 5 (limit: 9418)"),
          out("     Memory: 28.4M"),
        ],
        cwd,
      };
    }

    case "docker":
      if (args[0] === "ps") {
        return {
          lines: [
            out("CONTAINER ID   IMAGE                 STATUS         PORTS                  NAMES"),
            out("8f2d1a6c4b91   wali/api:1.12.0        Up 3 days      127.0.0.1:8080->8080/tcp   wali-api"),
            out("c4a90e72d118   redis:7.4-alpine      Up 3 days      6379/tcp               wali-cache"),
            out("1b73d02f8ee4   postgres:16-alpine    Up 3 days      5432/tcp               wali-db"),
          ],
          cwd,
        };
      }
      return { lines: [out("docker: 演示终端仅支持 `docker ps`", "system")], cwd };

    case "tail": {
      const target = args.find((arg) => !arg.startsWith("-"));
      if (!target) return { lines: [out("tail: missing file operand", "error")], cwd };
      return {
        lines: [
          out("2026/11/23 09:41:02 [error] 1420#1420: *8841 connect() failed (111: Connection refused) while connecting to upstream", "error"),
          out("2026/11/23 09:41:02 [error] 1420#1420: *8841 upstream: \"http://127.0.0.1:8080/health\"", "error"),
          out("2026/11/23 09:41:03 [warn] 1420#1420: *8842 an upstream response is buffered to a temporary file", "system"),
          out("2026/11/23 09:41:05 [notice] 1420#1420: signal process started", "system"),
        ],
        cwd,
      };
    }

    case "journalctl":
      return {
        lines: [
          out("Nov 23 09:40:58 wali systemd[1]: Started A high performance web server and a reverse proxy server."),
          out("Nov 23 09:41:02 wali nginx[1420]: connect() failed (111: Connection refused) while connecting to upstream", "error"),
          out("Nov 23 09:41:09 wali systemd[1]: nginx.service: Deactivated successfully.", "system"),
        ],
        cwd,
      };

    case "ping":
      return {
        lines: [
          out(`PING ${args[0] ?? server.host} (${args[0] ?? server.host}) 56(84) bytes of data.`),
          out(`64 bytes from ${args[0] ?? server.host}: icmp_seq=1 ttl=58 time=18.4 ms`),
          out(`64 bytes from ${args[0] ?? server.host}: icmp_seq=2 ttl=58 time=17.9 ms`),
          out("--- 2 packets transmitted, 2 received, 0% packet loss ---", "success"),
        ],
        cwd,
      };

    case "ssh":
      return {
        lines: [out("当前已处于会话中。WaliSSH 演示终端不支持嵌套 SSH。", "system")],
        cwd,
      };

    case "apt":
    case "apt-get":
      return {
        lines: [
          out(elevated ? "Reading package lists... Done" : "E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)", elevated ? "success" : "error"),
          out(elevated ? "演示环境已跳过实际安装。" : "E: Unable to acquire the dpkg frontend lock (Are you root?)", elevated ? "system" : "error"),
        ],
        cwd,
      };

    case "exit":
    case "logout":
      return {
        lines: [out(`与 ${server.name} 的连接已关闭。`, "system")],
        cwd,
        close: true,
      };

    case "clear":
    case "cls":
      return { lines: [], cwd };

    default:
      return {
        lines: [
          out(`${head}: command not found`, "error"),
          out("输入 help 查看演示终端支持的命令。", "system"),
        ],
        cwd,
      };
  }
}
