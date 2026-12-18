import type { CreativeDirectionId } from "../domain/enums.js";

export const STUDIO_TOKENS = {
  colors: {
    bgCanvas: "#0B0D10",
    bgSidebar: "#101217",
    bgElevated: "#14171D",
    bgCard: "#171B22",
    bgCardHover: "#1D222B",
    bgInput: "#12151B",
    borderSubtle: "rgba(255, 255, 255, 0.08)",
    borderDashed: "rgba(255, 255, 255, 0.16)",
    borderLime: "rgba(200, 249, 78, 0.78)",
    borderStrong: "rgba(200, 249, 78, 0.50)",
    inkPrimary: "#F5F7FA",
    inkSecondary: "#A2ABB8",
    inkMuted: "#6C7585",
    accentLime: "#C8F94E",
    accentLimeHover: "#D7FF6B",
    accentLimeInk: "#0A0E05",
    accentLimeGlow: "rgba(200, 249, 78, 0.22)",
    accentPurple: "#8B5CF6",
    accentPurpleGlow: "rgba(139, 92, 246, 0.22)",
    accentGold: "#D4AF6A",
    accentGoldInk: "#0E1015",
    statusOk: "#9EF01A",
    statusWarn: "#FBBF24",
    statusError: "#F87171"
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48
  },
  radii: {
    sm: 10,
    md: 14,
    lg: 18,
    pill: 999
  },
  typography: {
    fontDisplay: "'Plus Jakarta Sans', 'Space Grotesk', 'Segoe UI', sans-serif",
    fontBody: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
    fontMono:
      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    sizes: {
      display: 38,
      h1: 28,
      h2: 18,
      h3: 15,
      body: 14,
      caption: 12
    }
  },
  breakpoints: {
    phoneMax: 639,
    tabletMin: 640,
    tabletMax: 1023,
    desktopMin: 1024
  }
} as const;

export type DirectionImageKey =
  | "dir-cinematic-film"
  | "dir-corporate-ads"
  | "dir-performance-marketing"
  | "dir-micro-drama"
  | "dir-graphic-design";

export interface DirectionVisualTheme {
  readonly primaryHex: string;
  readonly secondaryHex: string;
  readonly accentHex: string;
  readonly badgeTone: string;
  readonly previewLabel: string;
  readonly ptTitle: string;
  readonly ptCategory: string;
  readonly ptDescription: string;
  readonly imageKey: DirectionImageKey;
}

export const DIRECTION_VISUAL_THEMES: Readonly<
  Record<CreativeDirectionId, DirectionVisualTheme>
> = {
  CINEMATIC_PRODUCT_FILM: {
    primaryHex: "#191512",
    secondaryHex: "#2A2118",
    accentHex: "#D4AF6A",
    badgeTone: "#F5D08A",
    previewLabel: "Vídeo Comercial",
    ptTitle: "Criar um vídeo",
    ptCategory: "Filme de Produto",
    ptDescription:
      "Apresenta o teu produto num vídeo comercial apelativo com luz cuidada e ritmo profissional.",
    imageKey: "dir-cinematic-film"
  },
  CORPORATE_CREATIVE_ADS: {
    primaryHex: "#111722",
    secondaryHex: "#1B2536",
    accentHex: "#7DD3FC",
    badgeTone: "#BAE6FD",
    previewLabel: "Anúncio Profissional",
    ptTitle: "Criar publicidade",
    ptCategory: "Anúncio de Marca & Produto",
    ptDescription:
      "Transforma fotografias ou artes simples em anúncios claros, credíveis e prontos a publicar.",
    imageKey: "dir-corporate-ads"
  },
  PERFORMANCE_MARKETING: {
    primaryHex: "#1B1319",
    secondaryHex: "#2B1B27",
    accentHex: "#FB7185",
    badgeTone: "#FECDD3",
    previewLabel: "Campanha Multi-Formato",
    ptTitle: "Criar uma campanha",
    ptCategory: "Várias Versões Coordenadas",
    ptDescription:
      "Prepara variações coordenadas do mesmo produto para publicar no feed, anúncios e stories.",
    imageKey: "dir-performance-marketing"
  },
  MICRO_DRAMA_PRODUCT_STORY: {
    primaryHex: "#16141F",
    secondaryHex: "#241F36",
    accentHex: "#C084FC",
    badgeTone: "#E9D5FF",
    previewLabel: "História & Movimento",
    ptTitle: "Animar uma arte",
    ptCategory: "Movimento & Narrativa",
    ptDescription:
      "Prepara imagens, logótipos e criativos para ganhar vida com movimento e narrativa visual.",
    imageKey: "dir-micro-drama"
  },
  ARTISTIC_GRAPHIC_DESIGN: {
    primaryHex: "#111917",
    secondaryHex: "#1A2B26",
    accentHex: "#5EEAD4",
    badgeTone: "#CCFBF1",
    previewLabel: "Melhoria Visual",
    ptTitle: "Melhorar uma imagem",
    ptCategory: "Transformação Visual",
    ptDescription:
      "Eleva imagens criadas noutras IAs ou designs fracos com melhor luz, composição e acabamento.",
    imageKey: "dir-graphic-design"
  }
};
