import type { ServerConfig } from "../types";

export function homeDir(server: ServerConfig): string {
  return server.username === "root" ? "/root" : `/home/${server.username}`;
}

export function displayCwd(server: ServerConfig, cwd: string): string {
  const home = homeDir(server);
  if (cwd === home) return "~";
  if (cwd.startsWith(`${home}/`)) return `~${cwd.slice(home.length)}`;
  return cwd;
}
