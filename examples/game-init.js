import { createQuizzApp } from "../dist/index.js";

let disposeCurrent = null;

export async function mountStandaloneQuiz(container) {
  if (disposeCurrent) {
    await disposeCurrent();
  }

  const app = createQuizzApp({
    limit: 5,
    randomizeQuestions: true,
    persistPlayerByClient: true
  });

  await app.mount(container);
  disposeCurrent = async () => app.unmount();
}
