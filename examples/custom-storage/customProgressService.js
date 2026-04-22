export class LocalOrMemoryQuizzProgressService {
  constructor(options = {}) {
    this.storageKey = options.storageKey ?? "playroom-custom-progress";
    this.memoryState = {
      creditsByPlayer: {},
      sessions: []
    };
  }

  async getCredits(playerName) {
    const state = this.readState();
    return state.creditsByPlayer[playerName] ?? 0;
  }

  async addCredits(playerName, amount) {
    const state = this.readState();
    const current = state.creditsByPlayer[playerName] ?? 0;
    const next = current + amount;
    state.creditsByPlayer[playerName] = next;
    this.writeState(state);
    return next;
  }

  async addLeaderboardEntry(entry) {
    const state = this.readState();
    state.sessions.push({
      playerName: entry.playerName,
      score: entry.score,
      total: entry.total,
      creditsGained: entry.creditsGained,
      creditsAfter: entry.creditsAfter,
      playedAt: entry.playedAt
    });
    this.writeState(state);
  }

  async getLeaderboard(limit = 20) {
    const state = this.readState();
    const aggregated = this.aggregateSessions(state.sessions);
    aggregated.sort((a, b) => b.totalCredits - a.totalCredits);
    return aggregated.slice(0, limit);
  }

  aggregateSessions(sessions) {
    const byPlayer = new Map();

    for (const session of sessions) {
      const existing = byPlayer.get(session.playerName) ?? {
        playerName: session.playerName,
        totalCredits: 0,
        bestScore: 0,
        totalGamesPlayed: 0,
        totalRightAnswers: 0,
        totalWrongAnswers: 0,
        lastPlayedAt: session.playedAt
      };

      const wrongAnswers = Math.max(0, session.total - session.score);
      existing.totalCredits += session.creditsAfter;
      existing.bestScore = Math.max(existing.bestScore, session.score);
      existing.totalGamesPlayed += 1;
      existing.totalRightAnswers += session.score;
      existing.totalWrongAnswers += wrongAnswers;

      if (new Date(session.playedAt) > new Date(existing.lastPlayedAt)) {
        existing.lastPlayedAt = session.playedAt;
      }

      byPlayer.set(session.playerName, existing);
    }

    return Array.from(byPlayer.values());
  }

  readState() {
    const fromStorage = this.readFromLocalStorage();
    if (fromStorage) {
      return fromStorage;
    }
    return {
      creditsByPlayer: { ...this.memoryState.creditsByPlayer },
      sessions: [...this.memoryState.sessions]
    };
  }

  writeState(state) {
    if (this.writeToLocalStorage(state)) {
      return;
    }

    this.memoryState = {
      creditsByPlayer: { ...state.creditsByPlayer },
      sessions: [...state.sessions]
    };
  }

  readFromLocalStorage() {
    if (typeof localStorage === "undefined") {
      return null;
    }

    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        return null;
      }

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return null;
      }

      return {
        creditsByPlayer: parsed.creditsByPlayer ?? {},
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
      };
    } catch {
      return null;
    }
  }

  writeToLocalStorage(state) {
    if (typeof localStorage === "undefined") {
      return false;
    }

    try {
      localStorage.setItem(this.storageKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }
}
