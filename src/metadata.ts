import { createQuizzApp } from "./quizzGame.js";
import type { QuizzGameConfig } from "./types.js";
import { metadataLocales } from "./generated/metadataLocales.js";

export interface QuizzMetadataOptions {
  id?: string;
  name?: string;
  description?: string;
  tags?: string[];
  locales?: Record<string, { name?: string; description?: string; tags?: string[] }>;
  icon?: string;
}

const defaultIcon = new URL("./assets/quizz-icon.svg", import.meta.url).href;
const defaultMetadata = metadataLocales.en ?? { name: "", description: "", tags: [] };

export function createQuizzMetadataDefinition(options: QuizzMetadataOptions = {}) {
  return {
    id: options.id ?? "smart-quizz-en",
    name: options.name ?? defaultMetadata.name ?? "",
    icon: options.icon ?? defaultIcon,
    description: options.description ?? defaultMetadata.description ?? "",
    tags: options.tags ?? defaultMetadata.tags ?? [],
    locales: options.locales ?? metadataLocales,
    async createInstance(context: { gameConfig?: Partial<QuizzGameConfig> }) {
      const runtimeConfig = context.gameConfig ?? {};
      return createQuizzApp(runtimeConfig);
    }
  };
}
