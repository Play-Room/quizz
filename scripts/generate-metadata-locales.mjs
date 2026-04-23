import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const localesDir = resolve("src/locales");
const outputFile = resolve("src/generated/metadataLocales.ts");
const localeCodes = ["en", "sr"];

const metadataLocales = {};

for (const localeCode of localeCodes) {
  const localeFile = resolve(localesDir, `${localeCode}.json`);
  const localeContent = JSON.parse(await readFile(localeFile, "utf8"));
  metadataLocales[localeCode] = localeContent.metadata ?? {};
}

const fileContent = `export const metadataLocales = ${JSON.stringify(metadataLocales, null, 2)} as const;\n`;

await mkdir(dirname(outputFile), { recursive: true });
await writeFile(outputFile, fileContent, "utf8");