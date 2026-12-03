import { app, safeStorage, shell } from "electron";
import { mkdir, chmod } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";


const sdkPath = process.argv[2];
if (!sdkPath) {
  console.error("Usage: electron connect.mjs /path/to/sign-in-with-chatgpt-devkit");
  process.exit(2);
}

app.whenReady().then(async () => {
  if (!safeStorage.isEncryptionAvailable()) {
    console.error("macOS credential encryption is unavailable.");
    app.exit(1);
  }
  process.umask(0o077);
  const storageDir = join(homedir(), ".config", "chemistry-quiz-chatgpt");
  await mkdir(storageDir, { recursive: true, mode: 0o700 });
  await chmod(storageDir, 0o700);
  const { createChatGPT } = await import(pathToFileURL(resolve(sdkPath, "packages/local/dist/index.js")).href);
  const chatgpt = createChatGPT({
    appName: "Chemistry Quiz",
    appId: "chemistry-quiz",
    storageDir,
    redirectPort: 8787,
    sendHostId: true,
    credentialEncryption: {
      id: "macos-electron-safe-storage",
      isAvailable: () => safeStorage.isEncryptionAvailable(),
      encrypt: plaintext => safeStorage.encryptString(plaintext),
      decrypt: ciphertext => safeStorage.decryptString(Buffer.from(ciphertext))
    },
    async openBrowser(url) {
      if (new URL(url).origin !== "https://auth.openai.com") {
        throw new Error("Unexpected authorization origin");
      }
      await shell.openExternal(url);
    }
  });

  try {
    const session = await chatgpt.signIn();
    if (!session.sharing) throw new Error("Plan usage was not granted.");
    const [model] = await chatgpt.listModels();
    if (!model) throw new Error("No eligible model was returned.");
    const response = await chatgpt.streamResponse({ model: model.slug, input: "Reply with OK." });
    if (!response.text.trim()) throw new Error("Empty response.");
    console.log("ChatGPT plan connection verified.");
    app.exit(0);
  } catch (error) {
    console.error("ChatGPT connection failed.", typeof error?.code === "string" && /^[a-z0-9_]+$/i.test(error.code) ? error.code : "");
    app.exit(1);
  }
}).catch(() => {
  console.error("Could not start ChatGPT connection.");
  app.exit(1);
});
