/**
 * Genera los datos de talentos de la web a partir de lo descargado por `probe talents`.
 *
 *   pnpm --filter @minmax-codex/shared build
 *   pnpm --filter @minmax-codex/measure build-talents
 *
 * Lee tools/api-probe/out/talents/{trees,specs,media}, valida con `normalizeTalentSpec` y escribe
 * apps/web/public/data/talents/<clase>.json (una clase por archivo) y index.json.
 * Esa carpeta NO se versiona (datos de la API): se regenera en local y en el despliegue.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeTalentSpec } from "@minmax-codex/shared";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "api-probe", "out", "talents");
const outDir = join(here, "..", "..", "apps", "web", "public", "data", "talents");

async function loadDir(sub) {
  try {
    const files = (await readdir(join(root, sub))).filter((f) => f.endsWith(".json")).sort();
    return await Promise.all(
      files.map(async (f) => JSON.parse(await readFile(join(root, sub, f), "utf8"))),
    );
  } catch {
    console.error(`Falta ${join(root, sub)}: ejecuta antes \`probe talents\`.`);
    process.exit(1);
  }
}

let overrides = new Map();
let gridOverrides = new Map();
try {
  const file = JSON.parse(await readFile(join(here, "talent-overrides.json"), "utf8"));
  overrides = new Map(
    Object.entries(file.nodes ?? {}).map(([id, pos]) => [
      Number(id),
      { row: pos.row, col: pos.col },
    ]),
  );
  gridOverrides = new Map(
    Object.entries(file.byName ?? {}).map(([key, pos]) => [key, { row: pos.row, col: pos.col }]),
  );
} catch {
  // Sin correcciones manuales.
}

const [classTrees, specs, media] = await Promise.all([
  loadDir("trees"),
  loadDir("specs"),
  loadDir("media"),
]);

const icons = new Map();
for (const m of media) {
  const url = (m.assets ?? []).find((a) => a.key === "icon")?.value;
  if (typeof m.id === "number" && typeof url === "string") icons.set(m.id, url);
}

// Orden de las especializaciones tal como las lista el árbol de clase (el orden del juego).
const order = new Map();
for (const t of classTrees) {
  (t.spec_talent_trees ?? []).forEach((s, i) => {
    const id = s.key?.href?.match(/playable-specialization\/(\d+)/)?.[1];
    if (id) order.set(Number(id), i);
  });
}

const byClass = new Map();
const rejected = [];
const warnings = [];
for (const raw of specs) {
  const r = normalizeTalentSpec(raw, { icons, overrides, gridOverrides });
  if (!r.ok) {
    rejected.push({ id: r.id, name: raw?.name, reasons: r.reasons });
    continue;
  }
  for (const w of r.warnings) warnings.push(`${r.value.className}/${r.value.tree.name}: ${w}`);
  const list = byClass.get(r.value.classId) ?? { className: r.value.className, specs: [] };
  list.specs.push(r.value);
  byClass.set(r.value.classId, list);
}

await mkdir(outDir, { recursive: true });
const index = [];
for (const [classId, { className, specs: list }] of byClass) {
  list.sort((a, b) => (order.get(a.specId) ?? 99) - (order.get(b.specId) ?? 99));
  const slug = className.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const payload = {
    classId,
    className,
    specs: list.map((s) => ({ specId: s.specId, tree: s.tree })),
  };
  await writeFile(join(outDir, `${slug}.json`), JSON.stringify(payload));
  index.push({ slug, classId, className, specs: list.map((s) => s.tree.name) });
  const talents = list.reduce((n, s) => n + s.tree.nodes.length, 0);
  console.log(
    `${className.padEnd(10)} ${list.length} especializaciones, ${talents} talentos → ${slug}.json`,
  );
}
await writeFile(join(outDir, "index.json"), JSON.stringify(index));

console.log(
  `\nAceptadas: ${specs.length - rejected.length}/${specs.length}; iconos conocidos: ${icons.size}`,
);
if (warnings.length)
  console.log(`Avisos (${warnings.length}):\n  ${warnings.slice(0, 15).join("\n  ")}`);
if (rejected.length) {
  console.log(`Rechazadas (${rejected.length}):`);
  for (const r of rejected)
    console.log(`  ${r.name ?? r.id}: ${r.reasons.slice(0, 4).join(" | ")}`);
  // En el despliegue (`--allow-rejected`) las especializaciones rechazadas no detienen la publicación.
  if (!process.argv.includes("--allow-rejected")) process.exitCode = 1;
}
