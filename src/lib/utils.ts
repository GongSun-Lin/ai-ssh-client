export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortPath(path: string): string {
  if (path.length <= 34) return path;
  return `${path.slice(0, 14)}…${path.slice(-17)}`;
}

export function serverInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9一-龥]/g, " ").trim();
  if (!cleaned) return "SSH";
  const words = cleaned.split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return cleaned.length <= 2 ? cleaned.toUpperCase() : cleaned.slice(0, 2).toUpperCase();
}
