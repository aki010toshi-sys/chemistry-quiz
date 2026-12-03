import { createCipheriv, randomBytes } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";

process.umask(0o077);
try {
  await writeFile("storage.key", randomBytes(32), { flag: "wx", mode: 0o600 });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
const key = await readFile("storage.key");
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const plaintext = Buffer.concat(chunks);
const record = JSON.parse(plaintext);
if (!Array.isArray(record.profiles) || record.profiles.length !== 1) process.exit(2);
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
plaintext.fill(0);
const ciphertext = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
const output = { version: 3, provider: "chemistry-quiz-aes-gcm", ciphertext };
await writeFile("chatgpt-auth.next", JSON.stringify(output), { flag: "wx", mode: 0o600 });
await rename("chatgpt-auth.next", "chatgpt-auth.json");
