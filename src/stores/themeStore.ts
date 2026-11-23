import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeId = "dark" | "light" | "midnight" | "forest";

export interface ThemeUiColors {
  bgApp: string;
  bgHeader: string;
  bgSidebar: string;
  bgEditor: string;
  bgTerminal: string;
  bgElevated: string;
  bgInput: string;
  borderSoft: string;
  border: string;
  borderStrong: string;
  text: string;
  textStrong: string;
  textDim: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentText: string;
  teal: string;
  amber: string;
  red: string;
  redSoft: string;
  redText: string;
  green: string;
  statusbarBg: string;
  statusbarText: string;
  selection: string;
  shadow: string;
}

export interface ThemeTerminalColors {
  bg: string;
  text: string;
  muted: string;
  promptUser: string;
  promptAt: string;
  promptHost: string;
  promptCwd: string;
  symbol: string;
  command: string;
  success: string;
  error: string;
  system: string;
  caret: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  label: string;
  description: string;
  isDark: boolean;
  ui: ThemeUiColors;
  terminal: ThemeTerminalColors;
}

const dark: ThemeDefinition = {
  id: "dark",
  name: "dark",
  label: "VS Code Dark",
  description: "经典 VS Code 深色主题",
  isDark: true,
  ui: {
    bgApp: "#181818",
    bgHeader: "#181818",
    bgSidebar: "#1f1f1f",
    bgEditor: "#1f1f1f",
    bgTerminal: "#181818",
    bgElevated: "#252526",
    bgInput: "#1f1f1f",
    borderSoft: "#2b2b2b",
    border: "#3c3c3c",
    borderStrong: "#454545",
    text: "#cccccc",
    textStrong: "#e8e8e8",
    textDim: "#9d9d9d",
    textMuted: "#909090",
    accent: "#0e639c",
    accentHover: "#1177bb",
    accentText: "#ffffff",
    teal: "#4ec9b0",
    amber: "#d7ba7d",
    red: "#f14c4c",
    redSoft: "#f48771",
    redText: "#ffffff",
    green: "#4ec9b0",
    statusbarBg: "#007acc",
    statusbarText: "#ffffff",
    selection: "#264f78",
    shadow: "#000000",
  },
  terminal: {
    bg: "#181818",
    text: "#cccccc",
    muted: "#8a8a8a",
    promptUser: "#4ec9b0",
    promptAt: "#7d7d7d",
    promptHost: "#569cd6",
    promptCwd: "#d7ba7d",
    symbol: "#8a8a8a",
    command: "#e8e8e8",
    success: "#4ec9b0",
    error: "#f48771",
    system: "#8a8a8a",
    caret: "#4ec9b0",
  },
};

const light: ThemeDefinition = {
  id: "light",
  name: "light",
  label: "浅色",
  description: "明亮的浅色主题",
  isDark: false,
  ui: {
    bgApp: "#f3f3f3",
    bgHeader: "#f8f8f8",
    bgSidebar: "#f3f3f3",
    bgEditor: "#ffffff",
    bgTerminal: "#ffffff",
    bgElevated: "#ffffff",
    bgInput: "#ffffff",
    borderSoft: "#e5e5e5",
    border: "#d4d4d4",
    borderStrong: "#c4c4c4",
    text: "#333333",
    textStrong: "#1f1f1f",
    textDim: "#616161",
    textMuted: "#6b6b6b",
    accent: "#0066b8",
    accentHover: "#005a9e",
    accentText: "#ffffff",
    teal: "#0f7b6c",
    amber: "#8a6d1f",
    red: "#c42b1c",
    redSoft: "#b3261e",
    redText: "#ffffff",
    green: "#0f7b6c",
    statusbarBg: "#0066b8",
    statusbarText: "#ffffff",
    selection: "#add6ff",
    shadow: "#000000",
  },
  terminal: {
    bg: "#ffffff",
    text: "#333333",
    muted: "#6b6b6b",
    promptUser: "#0f7b6c",
    promptAt: "#767676",
    promptHost: "#0451a5",
    promptCwd: "#8a6d1f",
    symbol: "#767676",
    command: "#1f1f1f",
    success: "#0f7b6c",
    error: "#b3261e",
    system: "#6b6b6b",
    caret: "#0451a5",
  },
};

const midnight: ThemeDefinition = {
  id: "midnight",
  name: "midnight",
  label: "GitHub Dark",
  description: "GitHub 风格深色主题",
  isDark: true,
  ui: {
    bgApp: "#0d1117",
    bgHeader: "#161b22",
    bgSidebar: "#0d1117",
    bgEditor: "#0d1117",
    bgTerminal: "#010409",
    bgElevated: "#161b22",
    bgInput: "#0d1117",
    borderSoft: "#21262d",
    border: "#30363d",
    borderStrong: "#3d444d",
    text: "#c9d1d9",
    textStrong: "#f0f6fc",
    textDim: "#8b949e",
    textMuted: "#8b949e",
    accent: "#1f6feb",
    accentHover: "#2f81f7",
    accentText: "#ffffff",
    teal: "#3fb950",
    amber: "#d29922",
    red: "#f85149",
    redSoft: "#ff7b72",
    redText: "#ffffff",
    green: "#3fb950",
    statusbarBg: "#1f6feb",
    statusbarText: "#ffffff",
    selection: "#264f78",
    shadow: "#000000",
  },
  terminal: {
    bg: "#010409",
    text: "#c9d1d9",
    muted: "#8b949e",
    promptUser: "#3fb950",
    promptAt: "#6e7681",
    promptHost: "#58a6ff",
    promptCwd: "#d29922",
    symbol: "#8b949e",
    command: "#f0f6fc",
    success: "#3fb950",
    error: "#ff7b72",
    system: "#8b949e",
    caret: "#58a6ff",
  },
};

const forest: ThemeDefinition = {
  id: "forest",
  name: "forest",
  label: "森林",
  description: "绿色调的护眼主题",
  isDark: true,
  ui: {
    bgApp: "#0d1711",
    bgHeader: "#122018",
    bgSidebar: "#101c15",
    bgEditor: "#0f1a14",
    bgTerminal: "#0a130e",
    bgElevated: "#17251c",
    bgInput: "#101f17",
    borderSoft: "#21362a",
    border: "#2f4a37",
    borderStrong: "#3d5c46",
    text: "#c8d8ca",
    textStrong: "#e8f3e9",
    textDim: "#9db3a1",
    textMuted: "#87a08c",
    accent: "#4cc07e",
    accentHover: "#5fd28f",
    accentText: "#0a1a11",
    teal: "#7ee2a8",
    amber: "#e0c36a",
    red: "#ff8a80",
    redSoft: "#ff9e95",
    redText: "#1a0b08",
    green: "#7ee2a8",
    statusbarBg: "#1d5a39",
    statusbarText: "#eaf7ee",
    selection: "#2f5c41",
    shadow: "#000000",
  },
  terminal: {
    bg: "#0a130e",
    text: "#c8d8ca",
    muted: "#87a08c",
    promptUser: "#7ee2a8",
    promptAt: "#5e7a64",
    promptHost: "#7cc7ff",
    promptCwd: "#e0c36a",
    symbol: "#87a08c",
    command: "#e8f3e9",
    success: "#7ee2a8",
    error: "#ff8a80",
    system: "#87a08c",
    caret: "#7ee2a8",
  },
};

export const THEMES: ThemeDefinition[] = [dark, light, midnight, forest];

export function getTheme(themeId: ThemeId): ThemeDefinition {
  return THEMES.find((theme) => theme.id === themeId) ?? dark;
}

const UI_VARIABLES: Array<[keyof ThemeUiColors, string]> = [
  ["bgApp", "--bg-app"],
  ["bgHeader", "--bg-header"],
  ["bgSidebar", "--bg-sidebar"],
  ["bgEditor", "--bg-editor"],
  ["bgTerminal", "--bg-terminal"],
  ["bgElevated", "--bg-elevated"],
  ["bgInput", "--bg-input"],
  ["borderSoft", "--border-soft"],
  ["border", "--border"],
  ["borderStrong", "--border-strong"],
  ["text", "--text"],
  ["textStrong", "--text-strong"],
  ["textDim", "--text-dim"],
  ["textMuted", "--text-muted"],
  ["accent", "--accent"],
  ["accentHover", "--accent-hover"],
  ["accentText", "--accent-text"],
  ["teal", "--teal"],
  ["amber", "--amber"],
  ["red", "--red"],
  ["redSoft", "--red-soft"],
  ["redText", "--red-text"],
  ["green", "--green"],
  ["statusbarBg", "--statusbar-bg"],
  ["statusbarText", "--statusbar-text"],
  ["selection", "--selection"],
  ["shadow", "--shadow"],
];

const TERMINAL_VARIABLES: Array<[keyof ThemeTerminalColors, string]> = [
  ["bg", "--term-bg"],
  ["text", "--term-text"],
  ["muted", "--term-muted"],
  ["promptUser", "--term-prompt-user"],
  ["promptAt", "--term-prompt-at"],
  ["promptHost", "--term-prompt-host"],
  ["promptCwd", "--term-prompt-cwd"],
  ["symbol", "--term-symbol"],
  ["command", "--term-command"],
  ["success", "--term-success"],
  ["error", "--term-error"],
  ["system", "--term-system"],
  ["caret", "--term-caret"],
];

export function applyTheme(theme: ThemeDefinition) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const [key, variable] of UI_VARIABLES) {
    root.style.setProperty(variable, theme.ui[key]);
  }
  for (const [key, variable] of TERMINAL_VARIABLES) {
    root.style.setProperty(variable, theme.terminal[key]);
  }
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.isDark ? "dark" : "light";

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = theme.ui.bgHeader;
}

interface ThemeState {
  themeId: ThemeId;
  setTheme: (themeId: ThemeId) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      themeId: "dark",
      setTheme: (themeId) => set({ themeId }),
    }),
    {
      name: "walissh.theme.v1",
      onRehydrateStorage: () => (state) => {
        applyTheme(getTheme(state?.themeId ?? "dark"));
      },
    },
  ),
);

applyTheme(getTheme(useThemeStore.getState().themeId));
