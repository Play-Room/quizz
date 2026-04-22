import { createQuizzApp } from "../../dist/index.js";
import { LocalOrMemoryQuizzProgressService } from "./customProgressService.js";

export async function mountCustomStorageQuiz(container) {
  const app = createQuizzApp({
    limit: 5,
    randomizeQuestions: true,
    persistPlayerByClient: true,
    progressService: new LocalOrMemoryQuizzProgressService({
      storageKey: "playroom-quizz-custom-storage-example"
    })
  });

  await app.mount(container);
  return app;
}
