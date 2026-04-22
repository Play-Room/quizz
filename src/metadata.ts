import { createQuizzApp } from "./quizzGame.js";
import type { QuizzGameConfig } from "./types.js";

export interface QuizzMetadataOptions {
  id?: string;
  name?: string;
  description?: string;
  tags?: string[];
  icon?: string;
}

const defaultTags = ["quizz", "knowledge"];
const defaultIcon = new URL("./assets/quizz-icon.svg", import.meta.url).href;

export function createQuizzMetadataDefinition(options: QuizzMetadataOptions = {}) {
  return {
    id: options.id ?? "smart-quizz-en",
    name: options.name ?? "Smart Quizz",
    icon: options.icon ?? defaultIcon,
    description: options.description ?? "Quizz game with multiple categories and languages.",
    tags: options.tags ?? defaultTags,
    async createInstance(context: { gameConfig?: Partial<QuizzGameConfig> }) {
      const runtimeConfig = context.gameConfig ?? {};
      return createQuizzApp(runtimeConfig);
    }
  };
}
