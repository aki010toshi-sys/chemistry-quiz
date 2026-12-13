import { createDecipheriv, createCipheriv, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createChatGPT } from "./sdk/packages/local/dist/index.js";

const root = dirname(fileURLToPath(import.meta.url));
const key = await readFile(join(root, "storage.key"));
const bankFile = join(homedir(), "weakness-study/current/app/static/past-exam/bank-v5.js");
const bank = vm.runInNewContext(await readFile(bankFile, "utf8") + "\n bank");
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const attempts = JSON.parse(Buffer.concat(chunks));
if (attempts.some(entry => !bank[typeof entry === "number" ? entry : entry.index])) process.exit(2);

const chatgpt = createChatGPT({
  appName: "Chemistry Quiz",
  appId: "chemistry-quiz",
  storageDir: root,
  redirectPort: 0,
  sendHostId: true,
  credentialEncryption: {
    id: "chemistry-quiz-aes-gcm",
    isAvailable: () => key.length === 32,
    encrypt(plaintext) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]);
    },
    decrypt(ciphertext) {
      const data = Buffer.from(ciphertext);
      const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
      decipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
    }
  }
});
const [model] = await chatgpt.listModels();
if (!model) process.exit(3);
const { text } = await chatgpt.streamResponse({
  model: model.slug,
  instructions: "高校化学の20問の解答を日本語で簡潔に分析してください。初回正解、誤答・わからない、解き直しでの改善を比較し、定着の手がかりと次に復習する項目を示してください。長期記憶や誤答原因を断定せず、問題番号を示してください。",
  input: JSON.stringify(attempts.map((entry, position) => {
    const legacy = typeof entry === "number";
    const { topic, prompt, answer, explanation } = bank[legacy ? entry : entry.index];
    const selected = legacy ? !answer : entry.selected;
    return { number: position + 1, topic, prompt, answer, selected,
      correct: selected === answer, review: !legacy && entry.review, explanation };
  }))
});
if (!text.trim()) process.exit(4);
process.stdout.write(text);
