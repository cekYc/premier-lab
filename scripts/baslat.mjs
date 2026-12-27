// Tek adımda çalıştırma: gerekiyorsa kurar ve derler, sunucuyu açar, hazır olunca
// tarayıcıyı gösterir.
//
//   node scripts/baslat.mjs             yalnızca bu bilgisayar
//   node scripts/baslat.mjs --ag        aynı ağdaki cihazlar (parola ister)
//   ... --tarayici-yok                  tarayıcıyı açma
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
process.chdir(root);

const lan = process.argv.includes("--ag");
const openBrowser = !process.argv.includes("--tarayici-yok");
const port = process.env.PORT || "3000";
const url = `http://localhost:${port}`;
const nextBin = path.join("node_modules", "next", "dist", "bin", "next");

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

if (Number(process.versions.node.split(".")[0]) < 22)
  stop(`Node.js 22 ya da üstü gerekiyor (sizdeki ${process.version}). https://nodejs.org`);

if (await isRunning()) {
  console.log(`Premier Lab zaten açık: ${url}`);
  show();
  process.exit(0);
}

if (isStale("node_modules/.package-lock.json", ["package.json", "package-lock.json"]))
  run(
    "Bağımlılıklar kuruluyor (ilk seferde birkaç dakika sürebilir)…",
    // Windows'ta npm bir .cmd dosyasıdır; kabuk üzerinden çağrılması gerekir
    () => spawnSync("npm install --no-audit --no-fund --loglevel=error", { stdio: "inherit", shell: true })
  );

const sources = ["app", "components", "lib", "proxy.ts", "next.config.ts", "postcss.config.mjs", "package-lock.json"];
if (isStale(".next/BUILD_ID", sources))
  run("Uygulama hazırlanıyor…", () => spawnSync(process.execPath, [nextBin, "build"], { stdio: "inherit" }));

if (lan) await askPassword();

const server = spawn(process.execPath, [nextBin, "start", "-H", lan ? "0.0.0.0" : "127.0.0.1", "-p", port], {
  stdio: ["ignore", "ignore", "inherit"],
});
server.on("exit", (code) => stop("Sunucu kapandı.", code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill());

for (let i = 0; i < 100 && !(await isRunning()); i++) await new Promise((r) => setTimeout(r, 200));
console.log(`\nPremier Lab açık: ${url}`);
if (lan) {
  console.log("Aynı ağdaki cihazlardan (kullanıcı adı boş kalabilir):");
  for (const address of lanAddresses()) console.log(`  http://${address}:${port}`);
}
console.log("Kapatmak için bu pencereyi kapatın.\n");
show();

/** Bu bağlantı noktasında Premier Lab mı çalışıyor? Başka bir programsa durur. */
async function isRunning() {
  let res;
  try {
    res = await fetch(`http://127.0.0.1:${port}/icon.svg`, { signal: AbortSignal.timeout(3000) });
  } catch {
    return false;
  }
  if ((await res.text()).includes("#ffd53d")) return true;
  return stop(`${port} numaralı bağlantı noktasını başka bir program kullanıyor. PORT=3001 gibi başka bir numara verin.`);
}

/** `output` yoksa ya da kaynaklardan biri ondan yeniyse true. */
function isStale(output, inputs) {
  if (!existsSync(output)) return true;
  const built = statSync(output).mtimeMs;
  const newest = (p) => {
    const s = statSync(p);
    if (!s.isDirectory()) return s.mtimeMs;
    return Math.max(s.mtimeMs, ...readdirSync(p).map((name) => newest(path.join(p, name))));
  };
  return inputs.some((p) => existsSync(p) && newest(p) > built);
}

function run(message, command) {
  console.log(message);
  if (command().status !== 0) stop("İşlem tamamlanamadı. Yukarıdaki mesajı kontrol edin.");
}

async function askPassword() {
  if (process.env.PREMIER_LAB_PASSWORD) return;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = process.stdin.isTTY ? await prompt.question("Takım arkadaşlarınızın gireceği parola: ") : "";
  prompt.close();
  if (!answer.trim())
    stop("Ağa açmak için parola gerekli. PREMIER_LAB_PASSWORD ayarını .env.local dosyasına da yazabilirsiniz.");
  process.env.PREMIER_LAB_PASSWORD = answer.trim();
}

function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((a) => a?.family === "IPv4" && !a.internal)
    .map((a) => a.address);
}

function show() {
  if (!openBrowser) return;
  const [command, args] =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

function stop(message, code = 1) {
  console.error(message);
  process.exit(code);
}
