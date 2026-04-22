import { createQuizzApp } from "../dist/index.js";

export async function mountMultiCategoryLanguageQuizz(container) {
  // Example with multiple categories and languages
  // Only the filters that have > 1 option will be displayed
  const app = createQuizzApp({
    // Questions are category/language-specific, answers are global for all categories
    questionsUrlPattern: "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/{category}/{language}.json",
    answersUrl: "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json",
    
    // Categories and languages as label maps (key is value used by service)
    categories: {
      animals: "Animals",
      animes: "Animes",
      biology: "Biology",
      books: "Books",
      business: "Business",
      fashion: "Fashion",
      games: "Games",
      movies: "Movies",
      music: "Music",
      science: "Science",
      sports: "Sports",
      technology: "Technology",
      tv_shows: "TV Shows"
    },
    defaultCategory: "technology",  // Used as default if categories.length > 1
    
    languages: {
      sr: "Српски",
      en: "English",
      fr: "Français",
      es: "Español",
      ja: "日本語",
      ru: "Русский",
      zh: "中文"
    },
    defaultLanguage: "en",  // Used as default if languages.length > 1
    
    // Game settings
    limit: 5,
    randomizeQuestions: true,
    themeColors: {
      primary: "#0f766e",
      secondary: "#14b8a6"
    },
    locale: "en",
    showLocaleSwitcher: true,
    theme: "light",
    showThemeSwitcher: true,
    persistPlayerByClient: true,
    leaderboardLimit: 20
  });

  await app.mount(container);
  return app;
}

export async function mountSingleCategoryMultiLanguageQuizz(container) {
  // Example: Only language filter will show (single category)
  const app = createQuizzApp({
    questionsUrlPattern: "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/{category}/{language}.json",
    answersUrl: "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json",
    
    // Single category - won't display filter
    categories: { technology: "Technology" },
    defaultCategory: "technology",
    
    // Multiple languages - will display filter
    languages: { en: "English", fr: "Français" },
    defaultLanguage: "en",
    
    limit: 10,
    randomizeQuestions: true,
    persistPlayerByClient: true
  });

  await app.mount(container);
  return app;
}

export async function mountSingleCategoryLanguageQuizz(container) {
  // Example: No filters will show (single category, single language)
  // Service won't receive category/language params - uses defaults instead
  const app = createQuizzApp({
    questionsUrlPattern: "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/{category}/{language}.json",
    answersUrl: "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json",
    
    // Single category - won't display filter
    categories: { technology: "Technology" },
    
    // Single language - won't display filter
    languages: { en: "English" },
    
    limit: 5,
    randomizeQuestions: true,
    persistPlayerByClient: true
  });

  await app.mount(container);
  return app;
}
