import { QuizzLeaderboardEntry, QuizzLeaderboardSessionRecord, QuizzProgressService } from "../types.js";

const DB_NAME = "playroom-quizz";
const DB_VERSION = 1;
const CREDITS_STORE = "credits";
const LEADERBOARD_STORE = "leaderboard";

interface CreditsRecord {
  playerName: string;
  credits: number;
}

interface LeaderboardRecord extends QuizzLeaderboardSessionRecord {
  id?: number;
}

class MemoryQuizzProgressService implements QuizzProgressService {
  private readonly credits = new Map<string, number>();

  private readonly leaderboard: LeaderboardRecord[] = [];

  async getCredits(playerName: string): Promise<number> {
    return this.credits.get(playerName) ?? 0;
  }

  async addCredits(playerName: string, amount: number): Promise<number> {
    const next = (this.credits.get(playerName) ?? 0) + amount;
    this.credits.set(playerName, next);
    return next;
  }

  async addLeaderboardEntry(entry: QuizzLeaderboardSessionRecord): Promise<void> {
    this.leaderboard.push(entry as LeaderboardRecord);
  }

  async getLeaderboard(limit = 20): Promise<QuizzLeaderboardEntry[]> {
    return this.aggregateLeaderboard(this.leaderboard, limit);
  }

  private aggregateLeaderboard(entries: LeaderboardRecord[], limit: number): QuizzLeaderboardEntry[] {
    const playerStats = new Map<
      string,
      {
        totalCredits: number;
        bestScore: number;
        totalGamesPlayed: number;
        totalRightAnswers: number;
        totalWrongAnswers: number;
        lastPlayedAt: string;
      }
    >();

    for (const entry of entries) {
      const existing = playerStats.get(entry.playerName) ?? {
        totalCredits: 0,
        bestScore: 0,
        totalGamesPlayed: 0,
        totalRightAnswers: 0,
        totalWrongAnswers: 0,
        lastPlayedAt: ""
      };

      const rightAnswers = entry.score;
      const wrongAnswers = entry.total - entry.score;

      const newStats = {
        totalCredits: existing.totalCredits + entry.creditsAfter,
        bestScore: Math.max(existing.bestScore, entry.score),
        totalGamesPlayed: existing.totalGamesPlayed + 1,
        totalRightAnswers: existing.totalRightAnswers + rightAnswers,
        totalWrongAnswers: existing.totalWrongAnswers + wrongAnswers,
        lastPlayedAt:
          !existing.lastPlayedAt || new Date(entry.playedAt) > new Date(existing.lastPlayedAt)
            ? entry.playedAt
            : existing.lastPlayedAt
      };

      playerStats.set(entry.playerName, newStats);
    }

    const aggregated: QuizzLeaderboardEntry[] = Array.from(playerStats.entries()).map(
      ([playerName, stats]) => ({
        playerName,
        totalCredits: stats.totalCredits,
        bestScore: stats.bestScore,
        totalGamesPlayed: stats.totalGamesPlayed,
        totalRightAnswers: stats.totalRightAnswers,
        totalWrongAnswers: stats.totalWrongAnswers,
        lastPlayedAt: stats.lastPlayedAt
      })
    );

    aggregated.sort((a, b) => b.totalCredits - a.totalCredits);
    return aggregated.slice(0, limit);
  }
}

export class IndexedDbQuizzProgressService implements QuizzProgressService {
  private readonly memoryFallback = new MemoryQuizzProgressService();

  async getCredits(playerName: string): Promise<number> {
    const db = await this.tryOpenDatabase();
    if (!db) {
      return this.memoryFallback.getCredits(playerName);
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(CREDITS_STORE, "readonly");
      const req = tx.objectStore(CREDITS_STORE).get(playerName);

      req.onsuccess = () => {
        const record = req.result as CreditsRecord | undefined;
        resolve(record?.credits ?? 0);
      };
      req.onerror = () => reject(req.error ?? new Error("Failed reading credits"));
    });
  }

  async addCredits(playerName: string, amount: number): Promise<number> {
    const db = await this.tryOpenDatabase();
    if (!db) {
      return this.memoryFallback.addCredits(playerName, amount);
    }

    const current = await this.getCredits(playerName);
    const next = current + amount;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CREDITS_STORE, "readwrite");
      tx.objectStore(CREDITS_STORE).put({ playerName, credits: next } satisfies CreditsRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed writing credits"));
    });

    return next;
  }

  async addLeaderboardEntry(entry: QuizzLeaderboardSessionRecord): Promise<void> {
    const db = await this.tryOpenDatabase();
    if (!db) {
      await this.memoryFallback.addLeaderboardEntry(entry);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LEADERBOARD_STORE, "readwrite");
      tx.objectStore(LEADERBOARD_STORE).add(entry satisfies LeaderboardRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed writing leaderboard"));
    });
  }

  async getLeaderboard(limit = 20): Promise<QuizzLeaderboardEntry[]> {
    const db = await this.tryOpenDatabase();
    if (!db) {
      return this.memoryFallback.getLeaderboard(limit);
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(LEADERBOARD_STORE, "readonly");
      const store = tx.objectStore(LEADERBOARD_STORE);
      const request = store.getAll();

      request.onsuccess = () => {
        const items = request.result as LeaderboardRecord[];
        const playerStats = new Map<
          string,
          {
            totalCredits: number;
            bestScore: number;
            totalGamesPlayed: number;
            totalRightAnswers: number;
            totalWrongAnswers: number;
            lastPlayedAt: string;
          }
        >();

        for (const entry of items) {
          const existing = playerStats.get(entry.playerName) ?? {
            totalCredits: 0,
            bestScore: 0,
            totalGamesPlayed: 0,
            totalRightAnswers: 0,
            totalWrongAnswers: 0,
            lastPlayedAt: ""
          };

          const rightAnswers = entry.score;
          const wrongAnswers = entry.total - entry.score;

          const newStats = {
            totalCredits: existing.totalCredits + entry.creditsAfter,
            bestScore: Math.max(existing.bestScore, entry.score),
            totalGamesPlayed: existing.totalGamesPlayed + 1,
            totalRightAnswers: existing.totalRightAnswers + rightAnswers,
            totalWrongAnswers: existing.totalWrongAnswers + wrongAnswers,
            lastPlayedAt:
              !existing.lastPlayedAt || new Date(entry.playedAt) > new Date(existing.lastPlayedAt)
                ? entry.playedAt
                : existing.lastPlayedAt
          };

          playerStats.set(entry.playerName, newStats);
        }

        const aggregated: QuizzLeaderboardEntry[] = Array.from(playerStats.entries()).map(
          ([playerName, stats]) => ({
            playerName,
            totalCredits: stats.totalCredits,
            bestScore: stats.bestScore,
            totalGamesPlayed: stats.totalGamesPlayed,
            totalRightAnswers: stats.totalRightAnswers,
            totalWrongAnswers: stats.totalWrongAnswers,
            lastPlayedAt: stats.lastPlayedAt
          })
        );

        aggregated.sort((a, b) => b.totalCredits - a.totalCredits);
        resolve(aggregated.slice(0, limit));
      };

      request.onerror = () => reject(request.error ?? new Error("Failed reading leaderboard"));
    });
  }

  private async tryOpenDatabase(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === "undefined") {
      return null;
    }

    return this.openDatabase();
  }

  private async openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(CREDITS_STORE)) {
          db.createObjectStore(CREDITS_STORE, { keyPath: "playerName" });
        }

        if (!db.objectStoreNames.contains(LEADERBOARD_STORE)) {
          const leaderboardStore = db.createObjectStore(LEADERBOARD_STORE, {
            keyPath: "id",
            autoIncrement: true
          });
          leaderboardStore.createIndex("playedAt", "playedAt", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Failed opening quizz database"));
    });
  }
}
