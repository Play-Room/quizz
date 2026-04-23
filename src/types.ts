export type QuizzQuestionType = "single" | "multiple";

export interface QuizzDataService {
  get<T = unknown>(url: string, init?: RequestInit): Promise<T>;
}

export interface QuizzAppInstance {
  mount(container: HTMLElement): Promise<void>;
  unmount(): Promise<void>;
}

export interface QuizzOption {
  id: string;
  text: string;
}

export interface QuizzQuestion {
  id: string;
  question: string;
  type: QuizzQuestionType;
  answers: QuizzOption[];
}

export type QuizzAnswerKey = Record<string, string[]>;

export interface QuizzContentService {
  loadQuestions(options?: { category?: string; language?: string }): Promise<QuizzQuestion[]>;
  loadAnswerKey(options?: { category?: string; language?: string }): Promise<QuizzAnswerKey>;
}

export interface QuizzLeaderboardSessionRecord {
  playerName: string;
  score: number;
  total: number;
  creditsGained: number;
  creditsAfter: number;
  playedAt: string;
}

export interface QuizzLeaderboardEntry {
  playerName: string;
  totalCredits: number;
  bestScore: number;
  totalGamesPlayed: number;
  totalRightAnswers: number;
  totalWrongAnswers: number;
  lastPlayedAt: string;
}

export interface QuizzProgressService {
  getCredits(playerName: string): Promise<number>;
  addCredits(playerName: string, amount: number): Promise<number>;
  addLeaderboardEntry(entry: QuizzLeaderboardSessionRecord): Promise<void>;
  getLeaderboard(limit?: number): Promise<QuizzLeaderboardEntry[]>;
}

export interface QuizzThemeColors {
  primary?: string;
  secondary?: string;
}

export type QuizzThemeMode = "light" | "dark";

export type QuizzLocale = "en" | "sr";

export interface QuizzGameConfig {
  contentService?: QuizzContentService;
  progressService?: QuizzProgressService;
  questionsUrl?: string;
  answersUrl?: string;
  dataService?: QuizzDataService;
  questionsUrlPattern?: string;
  answersUrlPattern?: string;
  limit?: number;
  randomizeQuestions?: boolean;
  leaderboardLimit?: number;
  persistPlayerByClient?: boolean;
  playerNameStorageKey?: string;
  autoStart?: boolean;
  defaultPlayerName?: string;
  categories?: string[] | Record<string, string>;
  defaultCategory?: string;
  languages?: string[] | Record<string, string>;
  defaultLanguage?: string;
  themeColors?: QuizzThemeColors;
  locale?: QuizzLocale;
  subscribeLocale?: (listener: (locale: string) => void) => void | (() => void);
  onLocaleChange?: (locale: QuizzLocale) => void;
  showLocaleSwitcher?: boolean;
  theme?: QuizzThemeMode;
  subscribeTheme?: (listener: (theme: string) => void) => void | (() => void);
  onThemeChange?: (theme: QuizzThemeMode) => void;
  showThemeSwitcher?: boolean;
}

export interface QuestionResult {
  questionId: string;
  selectedAnswerIds: string[];
  correctAnswerIds: string[];
  isCorrect: boolean;
}

export interface QuizzState {
  status: "idle" | "loading" | "ready" | "in-progress" | "finished" | "cancelled" | "leaderboard";
  playerName: string;
  selectedCategory?: string;
  selectedLanguage?: string;
  questions: QuizzQuestion[];
  currentIndex: number;
  score: number;
  credits: number;
  creditsGained: number;
  total: number;
  results: QuestionResult[];
  leaderboard: QuizzLeaderboardEntry[];
}
