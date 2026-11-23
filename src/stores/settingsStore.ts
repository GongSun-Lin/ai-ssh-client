import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ProviderId = "anthropic" | "openai" | "deepseek" | "custom";

export type ProviderField = "apiKey" | "baseUrl" | "model";

export interface ProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  short: string;
  description: string;
  baseUrl: string;
  model: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "anthropic",
    name: "Anthropic Claude",
    short: "AN",
    description: "适合长上下文推理与代码协作",
    baseUrl: "https://api.anthropic.com",
    model: "claude-sonnet-5-5",
  },
  {
    id: "openai",
    name: "OpenAI",
    short: "OA",
    description: "通用 GPT 模型与工具调用",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.1",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    short: "DS",
    description: "高性价比推理与代码模型",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  {
    id: "custom",
    name: "自定义模型",
    short: "CX",
    description: "接入兼容 OpenAI 协议的自定义端点",
    baseUrl: "",
    model: "",
  },
];

export const TERMINAL_FONTS: Array<{ label: string; value: string }> = [
  {
    label: "Cascadia Code",
    value: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
  },
  {
    label: "JetBrains Mono",
    value: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
  },
  {
    label: "Fira Code",
    value: '"Fira Code", "Cascadia Code", Consolas, monospace',
  },
  {
    label: "Consolas",
    value: 'Consolas, "Courier New", monospace',
  },
  {
    label: "系统等宽字体",
    value: '"SFMono-Regular", Menlo, Consolas, monospace',
  },
];

export const DEFAULT_TERMINAL_FONT = TERMINAL_FONTS[0].value;
export const DEFAULT_TERMINAL_FONT_SIZE = 13;

export function getProvider(providerId: ProviderId): ProviderPreset {
  return PROVIDER_PRESETS.find((provider) => provider.id === providerId) ?? PROVIDER_PRESETS[0];
}

function buildDefaultConfigs(): Record<ProviderId, ProviderConfig> {
  return PROVIDER_PRESETS.reduce(
    (configs, provider) => {
      configs[provider.id] = {
        apiKey: "",
        baseUrl: provider.baseUrl,
        model: provider.model,
      };
      return configs;
    },
    {} as Record<ProviderId, ProviderConfig>,
  );
}

interface SettingsState {
  providerId: ProviderId;
  configs: Record<ProviderId, ProviderConfig>;
  terminalFont: string;
  terminalFontSize: number;
  setProvider: (providerId: ProviderId) => void;
  updateProviderConfig: (field: ProviderField, value: string) => void;
  setTerminalFont: (font: string) => void;
  setTerminalFontSize: (size: number) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      providerId: "anthropic",
      configs: buildDefaultConfigs(),
      terminalFont: DEFAULT_TERMINAL_FONT,
      terminalFontSize: DEFAULT_TERMINAL_FONT_SIZE,
      setProvider: (providerId) => set({ providerId }),
      updateProviderConfig: (field, value) =>
        set((state) => ({
          configs: {
            ...state.configs,
            [state.providerId]: {
              ...state.configs[state.providerId],
              [field]: value,
            },
          },
        })),
      setTerminalFont: (terminalFont) => set({ terminalFont }),
      setTerminalFontSize: (size) =>
        set({ terminalFontSize: Math.min(20, Math.max(11, Math.round(size))) }),
    }),
    {
      name: "walissh.settings.v1",
    },
  ),
);
