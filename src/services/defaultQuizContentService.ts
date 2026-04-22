import { QuizzAnswerKey, QuizzContentService, QuizzDataService, QuizzQuestion } from "../types.js";

export const DEFAULT_QUESTIONS_URL =
  "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/technology/en.json";
export const DEFAULT_ANSWERS_URL =
  "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json";
export const DEFAULT_QUESTIONS_URL_PATTERN =
  "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/{category}/{language}.json";
export const DEFAULT_ANSWERS_URL_PATTERN =
  "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json";

interface DefaultQuizContentServiceOptions {
  dataService?: QuizzDataService;
  questionsUrl?: string;
  questionsUrlPattern?: string;
  answersUrl?: string;
  answersUrlPattern?: string;
}

class FetchQuizzDataService implements QuizzDataService {
  async get<T = unknown>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, init);
    if (!response.ok) {
      throw new Error(`Quizz data GET ${url} failed with status ${response.status}`);
    }

    return (await response.json()) as T;
  }
}

export class DefaultQuizContentService implements QuizzContentService {
  private readonly dataService: QuizzDataService;

  private readonly questionsUrl: string;

  private readonly questionsUrlPattern: string;

  private readonly answersUrl: string;

  private readonly answersUrlPattern: string;

  constructor(options: DefaultQuizContentServiceOptions = {}) {
    this.dataService = options.dataService ?? new FetchQuizzDataService();
    this.questionsUrl = options.questionsUrl ?? DEFAULT_QUESTIONS_URL;
    this.questionsUrlPattern = options.questionsUrlPattern ?? DEFAULT_QUESTIONS_URL_PATTERN;
    this.answersUrl = options.answersUrl ?? DEFAULT_ANSWERS_URL;
    this.answersUrlPattern = options.answersUrlPattern ?? options.answersUrl ?? DEFAULT_ANSWERS_URL_PATTERN;
  }

  private buildUrl(pattern: string, fallbackUrl: string, category?: string, language?: string): string {
    if (!category && !language) {
      return fallbackUrl;
    }

    return pattern
      .replace("{category}", category ?? "technology")
      .replace("{language}", language ?? "en");
  }

  async loadQuestions(options?: { category?: string; language?: string }): Promise<QuizzQuestion[]> {
    const url = this.buildUrl(this.questionsUrlPattern, this.questionsUrl, options?.category, options?.language);
    const payload = await this.dataService.get<unknown>(url);
    if (!Array.isArray(payload)) {
      throw new Error("Questions payload must be an array");
    }

    return payload
      .filter((question) => typeof question === "object" && question !== null)
      .map((question) => this.normalizeQuestion(question as Record<string, unknown>));
  }

  async loadAnswerKey(options?: { category?: string; language?: string }): Promise<QuizzAnswerKey> {
    const url = this.buildUrl(this.answersUrlPattern, this.answersUrl, options?.category, options?.language);
    let payload: unknown;

    try {
      payload = await this.dataService.get<unknown>(url);
    } catch {
      // Some datasets keep answers in a single global file instead of per-category paths.
      if (url === this.answersUrl) {
        throw new Error("Answer key payload must be an object");
      }
      payload = await this.dataService.get<unknown>(this.answersUrl);
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Answer key payload must be an object");
    }

    const answerKey: QuizzAnswerKey = {};

    for (const [questionId, answerIds] of Object.entries(payload)) {
      if (!Array.isArray(answerIds)) {
        continue;
      }

      answerKey[String(questionId)] = answerIds.map((id) => String(id));
    }

    return answerKey;
  }

  private normalizeQuestion(raw: Record<string, unknown>): QuizzQuestion {
    const id = String(raw.id ?? "");
    const question = String(raw.question ?? "");
    const type = raw.type === "single" ? "single" : "multiple";
    const answersRaw = Array.isArray(raw.answers) ? raw.answers : [];

    return {
      id,
      question,
      type,
      answers: answersRaw.map((option) => {
        const normalized = option as Record<string, unknown>;
        return {
          id: String(normalized.id ?? ""),
          text: String(normalized.text ?? "")
        };
      })
    };
  }
}
