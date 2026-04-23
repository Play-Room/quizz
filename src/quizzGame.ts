import { DefaultQuizContentService } from "./services/defaultQuizContentService.js";
import { IndexedDbQuizzProgressService } from "./services/indexedDbQuizzProgressService.js";
import {
  QuizzAppInstance,
  QuizzAnswerKey,
  QuizzContentService,
  QuizzGameConfig,
  QuizzLocale,
  QuizzProgressService,
  QuizzQuestion,
  QuizzState,
  QuizzThemeMode,
  QuestionResult
} from "./types.js";

const defaultConfig: QuizzGameConfig = {
  randomizeQuestions: false,
  leaderboardLimit: 20
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  const bSet = new Set(b);
  for (const item of a) {
    if (!bSet.has(item)) {
      return false;
    }
  }

  return true;
}

type TranslationMap = Record<string, unknown>;

class SimpleI18n {
  public language = "en";

  private resources: Record<string, TranslationMap> = {};

  async init(options: { lng: string; resources: Record<string, { translation: TranslationMap }> }): Promise<void> {
    this.language = options.lng;
    this.resources = Object.fromEntries(
      Object.entries(options.resources).map(([locale, value]) => [locale, value.translation])
    );
  }

  async changeLanguage(language: string): Promise<void> {
    this.language = language;
  }

  t(key: string, options?: Record<string, unknown>): string {
    const localeResource = this.resources[this.language] ?? this.resources.en ?? {};
    const template = this.resolveKey(localeResource, key);
    if (typeof template !== "string") {
      return key;
    }

    if (!options) {
      return template;
    }

    return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, token: string) => {
      const value = options[token];
      return value === undefined || value === null ? "" : String(value);
    });
  }

  private resolveKey(source: TranslationMap, key: string): unknown {
    return key.split(".").reduce<unknown>((accumulator, segment) => {
      if (!accumulator || typeof accumulator !== "object") {
        return undefined;
      }

      return (accumulator as TranslationMap)[segment];
    }, source);
  }
}

const QUIZZ_ICON_URL = new URL("./assets/quizz-icon.svg", import.meta.url).href;
const LOCALE_URL_BY_KEY: Record<QuizzLocale, string> = {
  en: new URL("./locales/en.json", import.meta.url).href,
  sr: new URL("./locales/sr.json", import.meta.url).href
};
const UI_LOCALE_LABELS: Record<QuizzLocale, string> = {
  en: "English",
  sr: "Srpski"
};

const TROPHY_ICON_BY_INDEX = [
  "<svg viewBox='0 0 24 24' fill='none' xmlns='http://www.w3.org/2000/svg'><path d='M7 3h10v3a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V3Z' fill='#F59E0B'/><path d='M5 5h2v1a4 4 0 0 1-4 4H2V8a3 3 0 0 1 3-3Z' fill='#FBBF24'/><path d='M17 5h2a3 3 0 0 1 3 3v2h-1a4 4 0 0 1-4-4V5Z' fill='#D97706'/><path d='M10 10h4v4h-4v-4Z' fill='#92400E'/><path d='M9 14h6v2H9v-2Z' fill='#B45309'/><path d='M8 16h8v2a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-2Z' fill='#78350F'/></svg>",
  "<svg viewBox='0 0 24 24' fill='none' xmlns='http://www.w3.org/2000/svg'><path d='M7 3h10v3a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V3Z' fill='#B45309'/><path d='M5 5h2v1a4 4 0 0 1-4 4H2V8a3 3 0 0 1 3-3Z' fill='#92400E'/><path d='M17 5h2a3 3 0 0 1 3 3v2h-1a4 4 0 0 1-4-4V5Z' fill='#78350F'/><path d='M10 10h4v4h-4v-4Z' fill='#7C2D12'/><path d='M9 14h6v2H9v-2Z' fill='#7C2D12'/><path d='M8 16h8v2a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-2Z' fill='#451A03'/></svg>",
  "<svg viewBox='0 0 24 24' fill='none' xmlns='http://www.w3.org/2000/svg'><path d='M7 3h10v3a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V3Z' fill='#94A3B8'/><path d='M5 5h2v1a4 4 0 0 1-4 4H2V8a3 3 0 0 1 3-3Z' fill='#CBD5E1'/><path d='M17 5h2a3 3 0 0 1 3 3v2h-1a4 4 0 0 1-4-4V5Z' fill='#64748B'/><path d='M10 10h4v4h-4v-4Z' fill='#475569'/><path d='M9 14h6v2H9v-2Z' fill='#334155'/><path d='M8 16h8v2a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-2Z' fill='#1E293B'/></svg>"
];

class QuizzGameInstance implements QuizzAppInstance {
  private readonly config: QuizzGameConfig;

  private readonly contentService: QuizzContentService;

  private readonly progressService: QuizzProgressService;

  private container: HTMLElement | null = null;

  private unsubscribeLocale: (() => void) | null = null;

  private unsubscribeTheme: (() => void) | null = null;

  private answerKey: QuizzAnswerKey = {};

  private theme: QuizzThemeMode = "light";

  private locale: QuizzLocale = "en";

  private readonly i18n = new SimpleI18n();

  private i18nReady = false;

  private selectedAnswerIds: string[] = [];

  private readyStep: "category" | "language" | "player" = "player";

  private readonly state: QuizzState = {
    status: "idle",
    playerName: "",
    questions: [],
    currentIndex: 0,
    score: 0,
    credits: 0,
    creditsGained: 0,
    total: 0,
    results: [],
    leaderboard: []
  };

  constructor(config: QuizzGameConfig, contentService: QuizzContentService, progressService: QuizzProgressService) {
    this.config = config;
    this.contentService = contentService;
    this.progressService = progressService;
  }

  private getPersistedPlayerName(): string | null {
    if (!this.config.persistPlayerByClient || typeof localStorage === "undefined") {
      return null;
    }

    const key = this.config.playerNameStorageKey ?? "playroom-quizz-player-name";
    return localStorage.getItem(key) ?? null;
  }

  private persistPlayerName(playerName: string): void {
    if (!this.config.persistPlayerByClient || typeof localStorage === "undefined") {
      return;
    }

    const key = this.config.playerNameStorageKey ?? "playroom-quizz-player-name";
    localStorage.setItem(key, playerName);
  }

  private clearPersistedPlayerName(): void {
    if (!this.config.persistPlayerByClient || typeof localStorage === "undefined") {
      return;
    }

    const key = this.config.playerNameStorageKey ?? "playroom-quizz-player-name";
    localStorage.removeItem(key);
  }

  private normalizeLocale(locale?: string): QuizzLocale {
    return locale === "sr" ? "sr" : "en";
  }

  private normalizeTheme(theme?: string): QuizzThemeMode {
    return theme === "dark" ? "dark" : "light";
  }

  private resolveLocale(): QuizzLocale {
    return this.locale;
  }

  private resolveTheme(): QuizzThemeMode {
    return this.theme;
  }

  private t(key: string, options?: Record<string, unknown>): string {
    if (!this.i18nReady) {
      return key;
    }

    return this.i18n.t(key, options) as string;
  }

  private async ensureI18n(): Promise<void> {
    if (this.i18nReady) {
      return;
    }

    const resources = await Promise.all(
      (Object.keys(LOCALE_URL_BY_KEY) as QuizzLocale[]).map(async (locale) => {
        const response = await fetch(LOCALE_URL_BY_KEY[locale]);
        if (!response.ok) {
          throw new Error(`Failed to load locale ${locale}`);
        }

        return [locale, await response.json()] as const;
      })
    );

    await this.i18n.init({
      lng: this.resolveLocale(),
      resources: Object.fromEntries(resources.map(([locale, translation]) => [locale, { translation }]))
    });

    this.i18nReady = true;
  }

  private async applyLocale(locale: QuizzLocale): Promise<void> {
    this.locale = locale;
    if (this.i18nReady) {
      await this.i18n.changeLanguage(locale);
    }
    this.config.onLocaleChange?.(locale);
    this.render();
  }

  private applyTheme(theme: QuizzThemeMode): void {
    this.theme = theme;
    this.config.onThemeChange?.(theme);
    this.render();
  }

  private getUiLocaleEntries(): Array<{ value: QuizzLocale; label: string }> {
    return (Object.keys(UI_LOCALE_LABELS) as QuizzLocale[]).map((locale) => ({
      value: locale,
      label: UI_LOCALE_LABELS[locale]
    }));
  }

  private ensureStyles(): void {
    if (typeof document === "undefined") {
      return;
    }

    if (document.getElementById("playroom-quizz-styles")) {
      return;
    }

    const style = document.createElement("style");
    style.id = "playroom-quizz-styles";
    style.textContent = `
      .prq-app{--brand-primary:#2563eb;--brand-secondary:#1d4ed8;--bg:#f4f7fb;--panel:#ffffff;--text:#0f172a;--muted:#64748b;--accent:var(--brand-primary);--accent-2:var(--brand-secondary);--border:color-mix(in srgb, var(--brand-primary) 14%, #cbd5e1);--chip:color-mix(in srgb, var(--brand-primary) 10%, #ffffff);--good:#16a34a;--bad:#dc2626;--good-row:#f0fdf4;--bad-row:#fef2f2;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:16px;padding:1rem;display:grid;grid-template-rows:auto 1fr;gap:0.9rem;height:100%;box-sizing:border-box;font-family:Segoe UI,sans-serif;}
      .prq-app.prq-dark{--bg:#0b1220;--panel:#121b2f;--text:#e2e8f0;--muted:#94a3b8;--accent:color-mix(in srgb, var(--brand-primary) 78%, #ffffff);--accent-2:color-mix(in srgb, var(--brand-secondary) 72%, #ffffff);--border:color-mix(in srgb, var(--brand-primary) 16%, #24334d);--chip:color-mix(in srgb, var(--brand-primary) 14%, #121b2f);--good:#22c55e;--bad:#f87171;--good-row:color-mix(in srgb, var(--good) 16%, var(--panel));--bad-row:color-mix(in srgb, var(--bad) 14%, var(--panel));}
      .prq-top{display:flex;justify-content:space-between;align-items:center;gap:.5rem;}
      .prq-brand{font-weight:700;font-size:1.05rem;}
      .prq-theme-btn{border:1px solid var(--border);background:var(--panel);color:var(--text);border-radius:999px;padding:.35rem .7rem;cursor:pointer;font-size:.82rem;}
      .prq-panel{background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:1rem;}
      .prq-center{text-align:center;display:grid;gap:.8rem;justify-items:center;}
      .prq-icon{width:72px;height:72px;display:grid;place-items:center;border-radius:20px;background:linear-gradient(160deg,#e2e8f0 0%,#cbd5e1 100%);overflow:hidden;}
      .prq-dark .prq-icon{background:linear-gradient(160deg,#1e293b 0%,#334155 100%);}
      .prq-icon img{width:72px;height:72px;object-fit:contain;display:block;}
      .prq-input,.prq-select{width:min(420px,100%);padding:.66rem .75rem;border-radius:10px;border:1px solid var(--border);background:var(--panel);color:var(--text);box-sizing:border-box;}
      .prq-btn{border:none;background:linear-gradient(180deg,var(--accent) 0%,var(--accent-2) 100%);color:#fff;border-radius:10px;padding:.62rem .95rem;cursor:pointer;font-weight:600;}
      .prq-btn.ghost{background:var(--chip);color:var(--accent-2);border:1px solid var(--border);}
      .prq-btn.warn{background:var(--chip);color:var(--bad);border:1px solid var(--border);}
      .prq-actions{display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center;}
      .prq-top3{display:grid;gap:.04rem;width:min(460px,100%);}
      .prq-top3-title{text-align:center;font-weight:700;}
      .prq-podium{display:grid;grid-template-columns:auto auto auto;grid-template-rows:auto;gap:0 .02rem;width:fit-content;margin:0 auto;align-items:start;justify-items:center;}
      .prq-podium-item{display:grid;justify-items:center;gap:.08rem;text-align:center;}
      .prq-podium-item.gold{grid-column:2;grid-row:1;}
      .prq-podium-item.bronze{grid-column:1;grid-row:1;transform:translateY(1.45rem);}
      .prq-podium-item.silver{grid-column:3;grid-row:1;transform:translateY(1.45rem);}
      .prq-podium-name{font-weight:700;}
      .prq-podium-credits{font-size:.8rem;color:var(--muted);}
      .prq-trophy{width:68px;height:68px;display:block;}
      .prq-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.85rem;margin:.15rem 0 .35rem;}
      .prq-stat{background:var(--chip);border:1px solid var(--border);padding:.75rem .6rem;border-radius:10px;text-align:center;}
      .prq-stat b{font-size:1.1rem;display:block;}
      .prq-question-head{display:grid;gap:1.5rem;text-align:center;}
      .prq-question-title{margin:0;text-align:center;}
      .prq-question-prompt{margin:0;padding:.75rem .85rem;background:var(--chip);border:1px solid var(--border);border-radius:10px;line-height:1.45;}
      .prq-options{display:grid;gap:.55rem;}
      .prq-option{border:1px solid var(--border);background:var(--panel);color:var(--text);padding:.65rem .75rem;border-radius:10px;text-align:left;cursor:pointer;}
      .prq-option.active{border-color:var(--accent);background:var(--chip);box-shadow:0 0 0 2px color-mix(in srgb, var(--accent) 24%, transparent);}
      .prq-badges{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.55rem;width:min(520px,100%);}
      .prq-badge-btn{border:1px solid var(--border);background:var(--panel);color:var(--text);padding:.55rem .65rem;border-radius:999px;cursor:pointer;font-weight:600;}
      .prq-badge-btn.active{background:var(--chip);border-color:var(--accent);color:var(--accent-2);}
      .prq-table{width:100%;border-collapse:collapse;font-size:.9rem;}
      .prq-table th,.prq-table td{padding:.55rem;border-bottom:1px solid var(--border);text-align:left;}
      .prq-table th{color:var(--muted);font-weight:600;}
      .prq-answer-row.correct{background:var(--good-row);}
      .prq-answer-row.incorrect{background:var(--bad-row);}
      .prq-answer-result.correct{color:var(--good);}
      .prq-answer-result.incorrect{color:var(--bad);}
      .prq-badge{display:inline-flex;align-items:center;gap:.35rem;background:var(--chip);border:1px solid var(--border);padding:.2rem .5rem;border-radius:999px;font-size:.75rem;color:var(--muted);}
    `;

    document.head.appendChild(style);
  }

  private createScreen(): HTMLElement {
    if (!this.container) {
      throw new Error("Quizz container is not mounted");
    }

    this.ensureStyles();
    this.container.innerHTML = "";

    const resolvedTheme = this.resolveTheme();
    const resolvedLocale = this.resolveLocale();
    if (this.i18nReady && this.i18n.language !== resolvedLocale) {
      void this.i18n.changeLanguage(resolvedLocale);
    }

    const app = document.createElement("section");
    app.className = `prq-app ${resolvedTheme === "dark" ? "prq-dark" : ""}`;

    const primaryColor = this.config.themeColors?.primary?.trim();
    const secondaryColor = this.config.themeColors?.secondary?.trim() || primaryColor;
    if (primaryColor) {
      app.style.setProperty("--brand-primary", primaryColor);
    }
    if (secondaryColor) {
      app.style.setProperty("--brand-secondary", secondaryColor);
    }

    const top = document.createElement("header");
    top.className = "prq-top";

    const brand = document.createElement("div");
    brand.className = "prq-brand";
    brand.textContent = this.t("brand");

    const controls = document.createElement("div");
    controls.style.display = "flex";
    controls.style.alignItems = "center";
    controls.style.gap = ".5rem";

    if (this.config.showLocaleSwitcher) {
      const localeSelect = document.createElement("select");
      localeSelect.className = "prq-select";
      localeSelect.style.width = "auto";
      localeSelect.style.minWidth = "94px";
      localeSelect.style.padding = ".36rem .5rem";
      localeSelect.style.fontSize = ".78rem";

      for (const locale of this.getUiLocaleEntries()) {
        const option = document.createElement("option");
        option.value = locale.value;
        option.textContent = locale.label;
        option.selected = locale.value === resolvedLocale;
        localeSelect.appendChild(option);
      }

      localeSelect.addEventListener("change", (event) => {
        const target = event.target as HTMLSelectElement;
        void this.applyLocale(this.normalizeLocale(target.value));
      });

      controls.appendChild(localeSelect);
    }

    if (this.config.showThemeSwitcher !== false) {
      const themeButton = document.createElement("button");
      themeButton.type = "button";
      themeButton.className = "prq-theme-btn";
      themeButton.textContent = resolvedTheme === "dark" ? this.t("theme.light") : this.t("theme.dark");
      themeButton.addEventListener("click", () => {
        this.applyTheme(resolvedTheme === "dark" ? "light" : "dark");
      });
      controls.appendChild(themeButton);
    }

    top.appendChild(brand);
    top.appendChild(controls);

    const body = document.createElement("div");
    body.style.display = "grid";
    body.style.gap = "0.9rem";
    body.style.minHeight = "0";
    body.style.overflowY = "auto";

    app.appendChild(top);
    app.appendChild(body);
    this.container.appendChild(app);
    return body;
  }

  async mount(container: HTMLElement): Promise<void> {
    this.container = container;
    this.theme = this.normalizeTheme(this.config.theme ?? this.theme);
    this.locale = this.normalizeLocale(this.config.locale ?? this.locale);

    const unsubscribeLocale = this.config.subscribeLocale?.((locale) => {
      const normalized = this.normalizeLocale(locale);
      this.locale = normalized;
      if (this.i18nReady) {
        void this.i18n.changeLanguage(normalized);
      }
      this.render();
    });
    this.unsubscribeLocale = typeof unsubscribeLocale === "function" ? unsubscribeLocale : null;

    const unsubscribeTheme = this.config.subscribeTheme?.((theme) => {
      this.theme = this.normalizeTheme(theme);
      this.render();
    });
    this.unsubscribeTheme = typeof unsubscribeTheme === "function" ? unsubscribeTheme : null;

    await this.ensureI18n();
    this.state.status = "ready";
    this.state.playerName = this.getPersistedPlayerName() ?? "";
    this.state.selectedCategory = this.config.defaultCategory ?? this.getCategoryEntries()[0]?.value;
    this.state.selectedLanguage = this.config.defaultLanguage ?? this.getLanguageEntries()[0]?.value;
    this.state.questions = [];
    this.state.currentIndex = 0;
    this.state.score = 0;
    this.state.credits = 0;
    this.state.creditsGained = 0;
    this.state.total = 0;
    this.state.results = [];
    this.selectedAnswerIds = [];
    this.readyStep = "player";
    await this.refreshLeaderboard();

    // Auto-start if enabled
    if (this.config.autoStart) {
      const playerName =
        this.getPersistedPlayerName() ?? this.config.defaultPlayerName ?? this.t("misc.autoPlayer");
      await this.startGame(playerName);
    } else {
      this.render();
    }
  }

  async unmount(): Promise<void> {
    this.unsubscribeLocale?.();
    this.unsubscribeTheme?.();
    this.unsubscribeLocale = null;
    this.unsubscribeTheme = null;
    if (this.container) {
      this.container.innerHTML = "";
    }
    this.container = null;
  }

  private async refreshLeaderboard(): Promise<void> {
    const limit = this.config.leaderboardLimit ?? 20;
    this.state.leaderboard = await this.progressService.getLeaderboard(limit);
  }

  private async startGame(playerName: string): Promise<void> {
    const normalizedPlayerName = playerName.trim();
    if (!normalizedPlayerName) {
      return;
    }

    this.state.status = "loading";
    this.state.playerName = normalizedPlayerName;
    this.render();

    const filterOptions = this.getFilterOptions();

    const [questions, answerKey] = await Promise.all([
      this.contentService.loadQuestions(filterOptions),
      this.contentService.loadAnswerKey(filterOptions)
    ]);

    const scopedQuestions = this.applyQuestionScoping(questions);
    const credits = await this.progressService.getCredits(normalizedPlayerName);

    this.answerKey = answerKey;
    this.state.questions = scopedQuestions;
    this.state.total = scopedQuestions.length;
    this.state.currentIndex = 0;
    this.state.score = 0;
    this.state.credits = credits;
    this.state.creditsGained = 0;
    this.state.results = [];
    this.selectedAnswerIds = [];
    this.state.status = this.state.total > 0 ? "in-progress" : "finished";

    this.render();
  }

  private getFilterOptions(): { category?: string; language?: string } {
    const options: { category?: string; language?: string } = {};
    const categories = this.getCategoryEntries();
    const languages = this.getLanguageEntries();

    if (categories.length > 1) {
      options.category = this.state.selectedCategory;
    }

    if (languages.length > 1) {
      options.language = this.state.selectedLanguage;
    }

    return options;
  }

  private cancelGame(): void {
    this.state.status = "cancelled";
    this.render();
  }

  private applyQuestionScoping(questions: QuizzQuestion[]): QuizzQuestion[] {
    let scoped = questions;

    if (typeof this.config.limit === "number" && this.config.limit > 0 && questions.length > this.config.limit) {
      scoped = this.randomlySelectQuestions(questions, this.config.limit);
    } else if (this.config.randomizeQuestions) {
      scoped = shuffle(scoped);
    }

    return scoped;
  }

  private randomlySelectQuestions(questions: QuizzQuestion[], count: number): QuizzQuestion[] {
    if (count >= questions.length) {
      return this.config.randomizeQuestions ? shuffle(questions) : [...questions];
    }

    const shuffled = shuffle(questions);
    return shuffled.slice(0, count);
  }

  private async handleSubmit(): Promise<void> {
    const question = this.state.questions[this.state.currentIndex];
    if (!question) {
      return;
    }

    const selectedAnswerIds = [...this.selectedAnswerIds];
    if (selectedAnswerIds.length === 0) {
      return;
    }

    const correctAnswerIds = this.answerKey[question.id] ?? [];
    const isCorrect = sameSet([...selectedAnswerIds].sort(), [...correctAnswerIds].sort());

    const result: QuestionResult = {
      questionId: question.id,
      selectedAnswerIds,
      correctAnswerIds,
      isCorrect
    };

    this.state.results.push(result);
    if (isCorrect) {
      this.state.score += 1;
    }

    this.state.currentIndex += 1;
    this.selectedAnswerIds = [];
    if (this.state.currentIndex >= this.state.questions.length) {
      await this.completeGame();
      return;
    }

    this.render();
  }

  private async completeGame(): Promise<void> {
    const creditsGained = this.state.score * 10;
    const creditsAfter = await this.progressService.addCredits(this.state.playerName, creditsGained);

    this.state.creditsGained = creditsGained;
    this.state.credits = creditsAfter;
    this.state.status = "finished";

    await this.progressService.addLeaderboardEntry({
      playerName: this.state.playerName,
      score: this.state.score,
      total: this.state.total,
      creditsGained,
      creditsAfter,
      playedAt: new Date().toISOString()
    } as any);

    await this.refreshLeaderboard();
    this.render();
  }

  private render(): void {
    if (!this.container) {
      return;
    }

    const body = this.createScreen();

    if (this.state.status === "loading") {
      const panel = document.createElement("section");
      panel.className = "prq-panel prq-center";
      panel.textContent = this.t("loading");
      body.appendChild(panel);
      return;
    }

    if (this.state.status === "ready") {
      this.renderStart(body);
      return;
    }

    if (this.state.status === "leaderboard") {
      this.renderLeaderboardScreen(body);
      return;
    }

    if (this.state.status === "cancelled") {
      this.renderCancelled(body);
      return;
    }

    if (this.state.status === "finished") {
      this.renderResults(body);
      return;
    }

    this.renderQuestion(body);
  }

  private centerStage(body: HTMLElement): void {
    body.style.alignContent = "center";
    body.style.justifyItems = "center";
  }

  private centerStagePanel(panel: HTMLElement, maxWidth = "min(640px, 100%)"): void {
    panel.style.width = maxWidth;
    panel.style.maxWidth = "100%";
    panel.style.boxSizing = "border-box";
    panel.style.justifySelf = "center";
  }

  private renderStart(body: HTMLElement): void {
    if (this.readyStep === "category") {
      this.renderCategoryStep(body);
      return;
    }

    if (this.readyStep === "language") {
      this.renderLanguageStep(body);
      return;
    }

    const panel = document.createElement("section");
    panel.className = "prq-panel prq-center";
  this.centerStage(body);
  this.centerStagePanel(panel, "min(560px, 100%)");

    const icon = document.createElement("div");
    icon.className = "prq-icon";
    const iconImage = document.createElement("img");
    iconImage.src = QUIZZ_ICON_URL;
    iconImage.alt = "Quizz icon";
    icon.appendChild(iconImage);
    panel.appendChild(icon);

    const persistedName = this.getPersistedPlayerName();

    const title = document.createElement("h3");
    title.textContent = persistedName
      ? this.t("welcome.named", { name: persistedName })
      : this.t("welcome.default");
    title.style.margin = "0";
    panel.appendChild(title);

    const startButton = document.createElement("button");
    startButton.type = "button";
    startButton.className = "prq-btn";
    startButton.textContent = this.t("actions.start");

    const persistedNameValue = persistedName?.trim() ?? "";
    const hideNameForm = Boolean(this.config.persistPlayerByClient && persistedNameValue);
    if (hideNameForm) {
      const changePlayerButton = document.createElement("button");
      changePlayerButton.type = "button";
      changePlayerButton.className = "prq-btn ghost";
      changePlayerButton.textContent = this.t("actions.changePlayer");
      changePlayerButton.addEventListener("click", () => {
        this.clearPersistedPlayerName();
        this.state.playerName = "";
        this.readyStep = "player";
        this.render();
      });

      startButton.addEventListener("click", () => {
        this.beginReadyFlow(persistedNameValue);
      });
      panel.appendChild(changePlayerButton);
      panel.appendChild(startButton);
    } else {
      startButton.type = "submit";

      const form = document.createElement("form");
      form.className = "prq-center";
      form.style.width = "100%";

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.placeholder = this.t("start.namePlaceholder");
      nameInput.required = true;
      nameInput.autocomplete = "off";
      nameInput.style.textAlign = "center";
      nameInput.maxLength = 50;
      nameInput.className = "prq-input";
      nameInput.value = persistedName ?? this.state.playerName;

      form.appendChild(nameInput);
      form.appendChild(startButton);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const playerName = nameInput.value;
        if (playerName.trim()) {
          this.persistPlayerName(playerName);
        }
        this.beginReadyFlow(playerName);
      });

      panel.appendChild(form);
    }

    panel.appendChild(this.renderTopThree());

    const leaderboardButton = document.createElement("button");
    leaderboardButton.type = "button";
    leaderboardButton.className = "prq-btn ghost";
    leaderboardButton.style.marginTop = "2rem";
    leaderboardButton.textContent = this.t("actions.leaderboard");
    leaderboardButton.addEventListener("click", () => {
      this.state.status = "leaderboard";
      this.render();
    });

    panel.appendChild(leaderboardButton);
    body.appendChild(panel);
  }

  private renderTopThree(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "prq-top3";

    const title = document.createElement("div");
    title.className = "prq-top3-title";
    title.textContent = this.t("start.topPlayers");
    wrapper.appendChild(title);

    const top = this.state.leaderboard.slice(0, 3);
    if (top.length === 0) {
      const empty = document.createElement("div");
      empty.className = "prq-badge";
      empty.textContent = this.t("start.noScoresYet");
      wrapper.appendChild(empty);
      return wrapper;
    }

    const grid = document.createElement("div");
    grid.className = "prq-podium";

    for (let i = 0; i < 3; i += 1) {
      const row = document.createElement("div");
      row.className = `prq-podium-item ${i === 0 ? "gold" : i === 1 ? "bronze" : "silver"}`;

      const trophy = document.createElement("span");
      trophy.className = "prq-trophy";
      trophy.innerHTML = TROPHY_ICON_BY_INDEX[i] ?? TROPHY_ICON_BY_INDEX[2];

      const player = top[i];
      const name = document.createElement("div");
      name.className = "prq-podium-name";
      name.textContent = player?.playerName ?? "---";

      const credits = document.createElement("div");
      credits.className = "prq-podium-credits";
      credits.textContent = player
        ? this.t("start.creditsValue", { count: player.totalCredits })
        : this.t("start.noScore");

      row.appendChild(trophy);
      row.appendChild(name);
      row.appendChild(credits);
      grid.appendChild(row);
    }

    wrapper.appendChild(grid);

    return wrapper;
  }

  private renderCategoryStep(body: HTMLElement): void {
    const entries = this.getCategoryEntries();
    if (entries.length <= 1) {
      if (this.getLanguageEntries().length > 1) {
        this.readyStep = "language";
        this.render();
        return;
      }

      void this.startGame(this.state.playerName);
      return;
    }

    const panel = document.createElement("section");
    panel.className = "prq-panel prq-center";
  this.centerStage(body);
  this.centerStagePanel(panel);

    const title = document.createElement("h3");
    title.textContent = this.t("steps.chooseCategory");
    title.style.margin = "0";

    const badges = document.createElement("div");
    badges.className = "prq-badges";

    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `prq-badge-btn ${this.state.selectedCategory === entry.value ? "active" : ""}`;
      button.textContent = entry.label;
      button.addEventListener("click", () => {
        this.state.selectedCategory = entry.value;
        if (this.getLanguageEntries().length > 1) {
          this.readyStep = "language";
          this.render();
          return;
        }

        void this.startGame(this.state.playerName);
      });
      badges.appendChild(button);
    }

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.className = "prq-btn ghost";
    backButton.textContent = this.t("actions.back");
    backButton.addEventListener("click", () => {
      this.readyStep = "player";
      this.render();
    });

    panel.appendChild(title);
    panel.appendChild(badges);
    panel.appendChild(backButton);
    body.appendChild(panel);
  }

  private renderLanguageStep(body: HTMLElement): void {
    const entries = this.getLanguageEntries();
    if (entries.length <= 1) {
      void this.startGame(this.state.playerName);
      return;
    }

    const panel = document.createElement("section");
    panel.className = "prq-panel prq-center";
  this.centerStage(body);
  this.centerStagePanel(panel);

    const title = document.createElement("h3");
    title.textContent = this.t("steps.chooseLanguage");
    title.style.margin = "0";

    const badges = document.createElement("div");
    badges.className = "prq-badges";

    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `prq-badge-btn ${this.state.selectedLanguage === entry.value ? "active" : ""}`;
      button.textContent = entry.label;
      button.addEventListener("click", () => {
        this.state.selectedLanguage = entry.value;
        void this.startGame(this.state.playerName);
      });
      badges.appendChild(button);
    }

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.className = "prq-btn ghost";
    backButton.textContent = this.t("actions.back");
    backButton.addEventListener("click", () => {
      this.readyStep = this.getCategoryEntries().length > 1 ? "category" : "player";
      this.render();
    });

    panel.appendChild(title);
    panel.appendChild(badges);
    panel.appendChild(backButton);
    body.appendChild(panel);
  }

  private renderLeaderboardScreen(body: HTMLElement): void {
    const panel = document.createElement("section");
    panel.className = "prq-panel";

    const header = document.createElement("div");
    header.className = "prq-actions";
    header.style.justifyContent = "space-between";

    const title = document.createElement("h3");
    title.textContent = this.t("leaderboard.title");
    title.style.margin = "0";

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.className = "prq-btn ghost";
    backButton.textContent = this.t("actions.back");
    backButton.addEventListener("click", () => {
      this.state.status = "ready";
      this.readyStep = "player";
      this.render();
    });

    header.appendChild(title);
    header.appendChild(backButton);
    panel.appendChild(header);
    panel.appendChild(this.renderLeaderboardSection());
    body.appendChild(panel);
  }

  private renderFilterSection(): HTMLElement | null {
    const categoryEntries = this.getCategoryEntries();
    const languageEntries = this.getLanguageEntries();
    const showCategories = categoryEntries.length > 1;
    const showLanguages = languageEntries.length > 1;

    if (!showCategories && !showLanguages) {
      return null;
    }

    const container = document.createElement("div");
    container.className = "prq-center";

    if (showCategories) {
      const label = document.createElement("label");
      label.textContent = `${this.t("filters.category")}: `;
      const select = document.createElement("select");
      select.className = "prq-select";
      select.addEventListener("change", (e) => {
        const target = e.target as HTMLSelectElement;
        this.state.selectedCategory = target.value;
      });

      for (const category of categoryEntries) {
        const option = document.createElement("option");
        option.value = category.value;
        option.textContent = category.label;
        if (this.state.selectedCategory === category.value) {
          option.selected = true;
        }
        select.appendChild(option);
      }

      label.appendChild(select);
      container.appendChild(label);
    }

    if (showLanguages) {
      const label = document.createElement("label");
      label.textContent = `${this.t("filters.language")}: `;
      const select = document.createElement("select");
      select.className = "prq-select";
      select.addEventListener("change", (e) => {
        const target = e.target as HTMLSelectElement;
        this.state.selectedLanguage = target.value;
      });

      for (const language of languageEntries) {
        const option = document.createElement("option");
        option.value = language.value;
        option.textContent = language.label;
        if (this.state.selectedLanguage === language.value) {
          option.selected = true;
        }
        select.appendChild(option);
      }

      label.appendChild(select);
      container.appendChild(label);
    }

    return container;
  }

  private toggleAnswer(question: QuizzQuestion, answerId: string): void {
    if (question.type === "single") {
      this.selectedAnswerIds = [answerId];
      this.render();
      return;
    }

    if (this.selectedAnswerIds.includes(answerId)) {
      this.selectedAnswerIds = this.selectedAnswerIds.filter((id) => id !== answerId);
    } else {
      this.selectedAnswerIds = [...this.selectedAnswerIds, answerId];
    }
    this.render();
  }

  private getLanguageEntries(): Array<{ value: string; label: string }> {
    if (!this.config.languages) {
      return [];
    }

    if (Array.isArray(this.config.languages)) {
      return this.config.languages.map((language) => ({ value: language, label: language }));
    }

    return Object.entries(this.config.languages)
      .filter(([value]) => Boolean(value))
      .map(([value, label]) => ({ value, label: label || value }));
  }

  private getCategoryEntries(): Array<{ value: string; label: string }> {
    if (!this.config.categories) {
      return [];
    }

    if (Array.isArray(this.config.categories)) {
      return this.config.categories.map((category) => ({ value: category, label: this.toReadableCategoryLabel(category) }));
    }

    return Object.entries(this.config.categories)
      .filter(([value]) => Boolean(value))
      .map(([value, label]) => ({ value, label: label || this.toReadableCategoryLabel(value) }));
  }

  private toReadableCategoryLabel(category: string): string {
    return category
      .replace(/_/g, " ")
      .split(" ")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  private renderCancelled(body: HTMLElement): void {
    const panel = document.createElement("section");
    panel.className = "prq-panel prq-center";
    this.centerStage(body);
    this.centerStagePanel(panel, "min(520px, 100%)");

    const title = document.createElement("h3");
    title.textContent = this.t("status.cancelledTitle");
    title.style.margin = "0";

    const message = document.createElement("p");
    message.textContent = this.t("status.cancelledMessage");
    message.style.margin = "0";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "prq-btn";
    button.textContent = this.t("actions.backToStart");
    button.addEventListener("click", () => {
      this.state.status = "ready";
      this.readyStep = "player";
      this.render();
    });

    panel.appendChild(title);
    panel.appendChild(message);
    panel.appendChild(button);
    body.appendChild(panel);
  }

  private renderQuestion(body: HTMLElement): void {
    const question = this.state.questions[this.state.currentIndex];
    if (!question) {
      this.state.status = "finished";
      this.renderResults(body);
      return;
    }

    const panel = document.createElement("section");
    panel.className = "prq-panel";
    panel.style.display = "grid";
    panel.style.gap = "0.9rem";

    const questionHead = document.createElement("div");
    questionHead.className = "prq-question-head";

    const title = document.createElement("h3");
    title.className = "prq-question-title";
    title.textContent = this.t("questionProgress", {
      current: this.state.currentIndex + 1,
      total: this.state.total
    });

    const prompt = document.createElement("p");
    prompt.className = "prq-question-prompt";
    prompt.textContent = question.question;

    questionHead.appendChild(title);
    questionHead.appendChild(prompt);

    const stats = document.createElement("div");
    stats.className = "prq-stats";

    const playerStat = document.createElement("div");
    playerStat.className = "prq-stat";
    playerStat.innerHTML = `<span>${this.t("labels.player")}</span><b>${this.state.playerName}</b>`;

    const scoreStat = document.createElement("div");
    scoreStat.className = "prq-stat";
    scoreStat.innerHTML = `<span>${this.t("labels.score")}</span><b>${this.state.score}/${this.state.total}</b>`;

    const creditsStat = document.createElement("div");
    creditsStat.className = "prq-stat";
    creditsStat.innerHTML = `<span>${this.t("labels.credits")}</span><b>${this.state.credits}</b>`;

    stats.appendChild(playerStat);
    stats.appendChild(scoreStat);
    stats.appendChild(creditsStat);

    const options = document.createElement("div");
    options.className = "prq-options";

    for (const option of question.answers) {
      const optionButton = document.createElement("button");
      optionButton.type = "button";
      optionButton.className = `prq-option ${this.selectedAnswerIds.includes(option.id) ? "active" : ""}`;
      optionButton.textContent = option.text;
      optionButton.addEventListener("click", () => {
        this.toggleAnswer(question, option.id);
      });
      options.appendChild(optionButton);
    }

    const actions = document.createElement("div");
    actions.className = "prq-actions";

    const nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.className = "prq-btn";
    nextButton.textContent = this.state.currentIndex + 1 === this.state.total ? this.t("actions.finish") : this.t("actions.next");
    nextButton.disabled = this.selectedAnswerIds.length === 0;
    if (nextButton.disabled) {
      nextButton.style.opacity = "0.5";
      nextButton.style.cursor = "not-allowed";
    }
    nextButton.addEventListener("click", () => {
      void this.handleSubmit();
    });

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "prq-btn warn";
    cancelButton.textContent = this.t("actions.cancel");
    cancelButton.addEventListener("click", () => {
      this.cancelGame();
    });

    actions.appendChild(nextButton);
    actions.appendChild(cancelButton);

    panel.appendChild(stats);
    panel.appendChild(questionHead);
    panel.appendChild(options);
    panel.appendChild(actions);
    body.appendChild(panel);
  }

  private beginReadyFlow(playerName: string): void {
    const normalizedPlayerName = playerName.trim();
    if (!normalizedPlayerName) {
      return;
    }

    this.state.playerName = normalizedPlayerName;

    if (this.getCategoryEntries().length > 1) {
      this.readyStep = "category";
      this.render();
      return;
    }

    if (this.getLanguageEntries().length > 1) {
      this.readyStep = "language";
      this.render();
      return;
    }

    void this.startGame(normalizedPlayerName);
  }

  private renderResults(body: HTMLElement): void {
    const panel = document.createElement("section");
    panel.className = "prq-panel";
    panel.style.display = "grid";
    panel.style.gap = "1rem";

    const title = document.createElement("h3");
    title.textContent = this.t("status.complete");
    title.style.margin = "0 0 .6rem";
    title.style.textAlign = "center";

    const stats = document.createElement("div");
    stats.className = "prq-stats";
    const scoreStat = document.createElement("div");
    scoreStat.className = "prq-stat";
    scoreStat.innerHTML = `<span>${this.t("labels.score")}</span><b>${this.state.score}/${this.state.total}</b>`;
    const earnedStat = document.createElement("div");
    earnedStat.className = "prq-stat";
    earnedStat.innerHTML = `<span>${this.t("labels.earned")}</span><b>+${this.state.creditsGained}</b>`;
    const totalStat = document.createElement("div");
    totalStat.className = "prq-stat";
    totalStat.innerHTML = `<span>${this.t("labels.totalCredits")}</span><b>${this.state.credits}</b>`;
    stats.appendChild(scoreStat);
    stats.appendChild(earnedStat);
    stats.appendChild(totalStat);

    panel.appendChild(title);
    panel.appendChild(stats);
    panel.appendChild(this.renderAnswersTable());

    const actions = document.createElement("div");
    actions.className = "prq-actions";
    actions.style.marginTop = "1.2rem";

    const restartButton = document.createElement("button");
    restartButton.type = "button";
    restartButton.className = "prq-btn";
    restartButton.textContent = this.t("actions.playAgain");
    restartButton.addEventListener("click", () => {
      this.state.status = "ready";
      this.readyStep = "player";
      this.render();
    });

    const leaderboardButton = document.createElement("button");
    leaderboardButton.type = "button";
    leaderboardButton.className = "prq-btn ghost";
    leaderboardButton.textContent = this.t("actions.leaderboard");
    leaderboardButton.addEventListener("click", () => {
      this.state.status = "leaderboard";
      this.render();
    });

    actions.appendChild(restartButton);
    actions.appendChild(leaderboardButton);
    panel.appendChild(actions);
    body.appendChild(panel);
  }

  private renderAnswersTable(): HTMLElement {
    const wrapper = document.createElement("section");
    wrapper.style.margin = "0.8rem 0 1.4rem";

    const title = document.createElement("h4");
    title.textContent = this.t("labels.answers");
    title.style.margin = "0 0 1rem";
    title.style.textAlign = "center";
    wrapper.appendChild(title);

    const table = document.createElement("table");
    table.className = "prq-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const label of ["#", this.t("labels.question"), this.t("labels.yourAnswer"), this.t("labels.correctAnswer"), this.t("labels.result")]) {
      const th = document.createElement("th");
      th.textContent = label;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < this.state.results.length; i += 1) {
      const result = this.state.results[i];
      const question = this.state.questions[i];

      const row = document.createElement("tr");
      row.className = `prq-answer-row ${result.isCorrect ? "correct" : "incorrect"}`;

      const numCell = document.createElement("td");
      numCell.textContent = String(i + 1);

      const questionCell = document.createElement("td");
      questionCell.textContent = question?.question ?? this.t("answersState.unknownQuestion");
      questionCell.style.fontWeight = "500";

      const yourAnswerCell = document.createElement("td");
      const yourAnswers = question?.answers
        .filter((opt) => result.selectedAnswerIds.includes(opt.id))
        .map((opt) => opt.text)
        .join(", ");
      yourAnswerCell.textContent = yourAnswers || this.t("answersState.notAnswered");

      const correctAnswerCell = document.createElement("td");
      const correctAnswers = question?.answers
        .filter((opt) => result.correctAnswerIds.includes(opt.id))
        .map((opt) => opt.text)
        .join(", ");
      correctAnswerCell.textContent = correctAnswers || this.t("answersState.unknown");

      const resultCell = document.createElement("td");
      resultCell.textContent = result.isCorrect ? "✓" : "✗";
      resultCell.className = `prq-answer-result ${result.isCorrect ? "correct" : "incorrect"}`;
      resultCell.style.fontWeight = "bold";

      row.appendChild(numCell);
      row.appendChild(questionCell);
      row.appendChild(yourAnswerCell);
      row.appendChild(correctAnswerCell);
      row.appendChild(resultCell);

      tbody.appendChild(row);
    }

    table.appendChild(thead);
    table.appendChild(tbody);
    wrapper.appendChild(table);
    return wrapper;
  }

  private renderLeaderboardSection(): HTMLElement {
    const wrapper = document.createElement("section");
    wrapper.style.marginTop = "0.8rem";

    const title = document.createElement("h4");
    title.textContent = this.t("leaderboard.title");
    title.style.margin = "0 0 .45rem";
    wrapper.appendChild(title);

    if (this.state.leaderboard.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = this.t("leaderboard.noScores");
      wrapper.appendChild(empty);
      return wrapper;
    }

    const table = document.createElement("table");
    table.className = "prq-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const label of [
      this.t("labels.rank"),
      this.t("labels.player"),
      this.t("labels.totalCredits"),
      this.t("labels.bestScore"),
      this.t("labels.games"),
      this.t("labels.right"),
      this.t("labels.wrong"),
      this.t("labels.lastPlayed")
    ]) {
      const th = document.createElement("th");
      th.textContent = label;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < this.state.leaderboard.length; i += 1) {
      const entry = this.state.leaderboard[i];
      const row = document.createElement("tr");
      const rank = i + 1;
      const lastPlayed = new Date(entry.lastPlayedAt).toLocaleString(this.resolveLocale());
      const cells = [
        `#${rank}`,
        entry.playerName,
        `${entry.totalCredits}`,
        `${entry.bestScore}`,
        `${entry.totalGamesPlayed}`,
        `${entry.totalRightAnswers}`,
        `${entry.totalWrongAnswers}`,
        lastPlayed
      ];

      for (const value of cells) {
        const td = document.createElement("td");
        td.textContent = value;
        row.appendChild(td);
      }

      tbody.appendChild(row);
    }

    table.appendChild(thead);
    table.appendChild(tbody);
    wrapper.appendChild(table);
    return wrapper;
  }
}

export function createQuizzApp(config: Partial<QuizzGameConfig> = {}): QuizzAppInstance {
  const mergedConfig: QuizzGameConfig = {
    ...defaultConfig,
    ...config
  };

  const contentService =
    mergedConfig.contentService ??
    new DefaultQuizContentService({
      dataService: mergedConfig.dataService,
      questionsUrl: mergedConfig.questionsUrl,
      questionsUrlPattern: mergedConfig.questionsUrlPattern,
      answersUrl: mergedConfig.answersUrl,
      answersUrlPattern: mergedConfig.answersUrlPattern
    });

  const progressService = mergedConfig.progressService ?? new IndexedDbQuizzProgressService();

  return new QuizzGameInstance(mergedConfig, contentService, progressService);
}
