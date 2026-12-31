/**
 * Runs Next.js with its WebAssembly compiler (and webpack).
 *
 * Only needed on Windows PCs where "Smart App Control" / Application Control
 * blocks Next.js's native compiler file (error: "An Application Control policy
 * has blocked this file"). Vercel and most machines do NOT need this.
 *
 *   npm run dev:wasm     npm run build:wasm     npm run start:wasm
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const command = process.argv[2] ?? "dev";
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const args = [nextBin, command, ...(command === "start" ? [] : ["--webpack"]), ...process.argv.slice(3)];

spawn(process.execPath, args, {
  stdio: "inherit",
  env: { ...process.env, NEXT_TEST_WASM_DIR: path.join(root, "node_modules", "@next", "swc-wasm-nodejs") },
}).on("exit", (code) => process.exit(code ?? 0));
