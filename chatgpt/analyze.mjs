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
const indexes = JSON.parse(Buffer.concat(chunks));
if (indexes.some(index => !bank[index])) process.exit(2);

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
  instructions: "高校化学の正誤問題の誤答を日本語で分析してください。誤答数から原因を断定せず、混同の可能性、判断の根拠、復習の優先順位を簡潔に整理してください。各項目では該当する問題番号に触れてください。",
  input: JSON.stringify(indexes.map((index, position) => {
    const { topic, prompt, answer, explanation, detail } = bank[index];
    return { number: position + 1, topic, prompt, answer, selected: !answer, explanation, detail };
  }))
});
if (!text.trim()) process.exit(4);
process.stdout.write(text);
