# Quizz Multi-Category, Multi-Language, and UI Control

## Overview

The quizz package supports:

- config-driven question categories
- config-driven question languages
- one shared global answers file for every category and language
- built-in UI localization with `en` and `sr`
- optional header locale switcher
- optional header theme switcher
- external control of locale and theme from the host dashboard

## Multi-Category and Multi-Language Setup

```javascript
import { createQuizzApp } from "@play-room/quizz";

const app = createQuizzApp({
  questionsUrlPattern:
    "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/{category}/{language}.json",
  answersUrl:
    "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json",
  categories: {
    animals: "Animals",
    science: "Science",
    sports: "Sports",
    technology: "Technology"
  },
  defaultCategory: "technology",
  languages: {
    en: "English",
    sr: "Српски",
    fr: "Français"
  },
  defaultLanguage: "en",
  limit: 5,
  randomizeQuestions: true,
  persistPlayerByClient: true
});

await app.mount(document.getElementById("game"));
```

## How the Start Flow Works

The current start flow is step-based:

1. Start screen
2. Category step when multiple categories exist
3. Question language step when multiple question languages exist
4. Quiz loading

If only one category or question language exists, that step is skipped automatically.

## Question and Answer Source Rules

Questions use category and language placeholders:

```javascript
questionsUrlPattern:
  "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/{category}/{language}.json"
```

Answers use the single shared file:

```javascript
answersUrl:
  "https://raw.githubusercontent.com/Play-Room/data/refs/heads/main/quizz/answers.json"
```

Unless you explicitly provide a custom `answersUrlPattern`, the package now assumes all answer keys live in the same global `answers.json` path.

## UI Locale Support

Built-in UI locales:

- `en`
- `sr`

Fixed locale:

```javascript
createQuizzApp({
  locale: "sr"
});
```

Show locale switcher in the header, to the left of the theme switcher:

```javascript
createQuizzApp({
  locale: "en",
  showLocaleSwitcher: true
});
```

## External Locale Control

```javascript
let currentLocale = "en";

createQuizzApp({
  getLocale: () => currentLocale,
  onLocaleChange: (nextLocale) => {
    currentLocale = nextLocale;
  },
  showLocaleSwitcher: true
});
```

## External Theme Control

```javascript
let currentTheme = "dark";

createQuizzApp({
  getTheme: () => currentTheme,
  onThemeChange: (nextTheme) => {
    currentTheme = nextTheme;
  },
  showThemeSwitcher: true
});
```

Hide the internal theme switcher if the dashboard already owns theme changes:

```javascript
createQuizzApp({
  theme: "dark",
  showThemeSwitcher: false
});
```

## Brand Colors

```javascript
createQuizzApp({
  themeColors: {
    primary: "#0f766e",
    secondary: "#14b8a6"
  }
});
```

These brand colors are used in both light and dark themes.

## Persistence Example

```javascript
createQuizzApp({
  persistPlayerByClient: true,
  playerNameStorageKey: "dashboard-player-name"
});
```

If a stored player name already exists, the start form is replaced with direct start plus a `Change Player` button.
