#!/usr/bin/env node
/**
 * Resume la FORMA de lo descargado por `probe talents` (out/talents/) para poder diseñar los esquemas.
 * Solo imprime estructura (claves, tipos, rangos numéricos) y una muestra recortada; no copia datos en bloque.
 *
 *   pnpm --filter @minmax-codex/api-probe inspect:talents
 *   pnpm --filter @minmax-codex/api-probe inspect:talents -- --chars=6000
 *   pnpm --filter @minmax-codex/api-probe inspect:talents -- --class=Rogue --only=specs
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs, toNumber } from "./lib.mjs";

const { flags } = parseArgs(process.argv.slice(2));
const root = join(import.meta.dirname, "out", "talents");
const maxChars = toNumber(flags.chars, 4000);

async function load(sub) {
  let files;
  try {
    files = (await readdir(join(root, sub))).filter((f) => f.endsWith(".json")).sort();
  } catch {
    console.error(
      `No existe ${join(root, sub)}: ejecuta antes \`probe talents\` (¿borraste out/?).`,
    );
    process.exit(1);
  }
  return Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(root, sub, f), "utf8"))),
  );
}

/** Descripción compacta de una estructura: tipos, y para arrays el primer elemento. */
function shape(value, depth = 0) {
  if (Array.isArray(value))
    return depth > 4 ? "[…]" : [`n=${value.length}`, shape(value[0], depth + 1)];
  if (value && typeof value === "object") {
    if (depth > 4) return "{…}";
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v, depth + 1)]));
  }
  return typeof value === "string" ? `string(${value.slice(0, 40)})` : typeof value;
}

/** Rango [mín, máx] de cada campo numérico de una lista de objetos planos. */
function numericRanges(list) {
  const acc = new Map();
  const walk = (o, path) => {
    if (typeof o === "number") {
      const r = acc.get(path) ?? [o, o];
      acc.set(path, [Math.min(r[0], o), Math.max(r[1], o)]);
    } else if (Array.isArray(o)) o.slice(0, 20).forEach((x) => walk(x, `${path}[]`));
    else if (o && typeof o === "object")
      for (const [k, v] of Object.entries(o))
        if (k !== "_links") walk(v, path ? `${path}.${k}` : k);
  };
  list.forEach((o) => walk(o, ""));
  return Object.fromEntries(
    [...acc].map(([k, v]) => [k, v[0] === v[1] ? v[0] : `${v[0]}…${v[1]}`]),
  );
}

const out = (title, data) => {
  const text = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  console.log(
    `\n── ${title} ──\n${text.length > maxChars ? `${text.slice(0, maxChars)}\n… (recortado; sube --chars)` : text}`,
  );
};

const trees = await load("trees");
const specs = await load("specs");
const talents = await load("talents");
const media = await load("media");

if (flags.only !== "specs") {
  out(`Árbol: forma (${trees.length} árboles)`, shape(trees[0]));
  const nodes = trees[0].talent_nodes ?? [];
  out(
    "Árbol 1: nodos por árbol",
    trees.map((t) => (t.talent_nodes ?? []).length),
  );
  out("Árbol 1: primeros 2 nodos completos", nodes.slice(0, 2));
  out(
    "Rangos numéricos de los nodos (todos los árboles)",
    numericRanges(trees.flatMap((t) => t.talent_nodes ?? [])),
  );
  out("Árbol 1: otros campos (sin nodos)", { ...trees[0], talent_nodes: `[${nodes.length}]` });
  out(`Talento: forma (${talents.length})`, shape(talents[0]));
  out("Talento: ejemplo recortado", { ...talents[0], _links: undefined });
  out("Medios: forma", shape(media[0]));
}
if (specs.length) {
  out(`Especialización: forma (${specs.length})`, shape(specs[0]));
  const stat = (list, key) => {
    const v = list.map((n) => n[key]).filter((x) => typeof x === "number");
    return v.length
      ? `${Math.min(...v)}…${Math.max(...v)} (${new Set(v).size} distintos)`
      : "sin dato";
  };
  out(
    "Por especialización: nodos y rejilla",
    specs.map((sp) => {
      const ns = sp.spec_talent_nodes ?? [];
      return {
        id: sp.id,
        name: sp.name,
        nodos: ns.length,
        display_row: stat(ns, "display_row"),
        display_col: stat(ns, "display_col"),
        x: stat(ns, "raw_position_x"),
        y: stat(ns, "raw_position_y"),
      };
    }),
  );
  const classIds = new Set(trees.flatMap((t) => (t.talent_nodes ?? []).map((n) => n.id)));
  const specIds = specs.flatMap((sp) => (sp.spec_talent_nodes ?? []).map((n) => n.id));
  out("Nodos de especialización vs árboles de clase", {
    nodosDeClase: classIds.size,
    nodosEnEspecializaciones: specIds.length,
    distintos: new Set(specIds).size,
    fueraDeLaClase: specIds.filter((id) => !classIds.has(id)).length,
  });
  out("Especialización 1: otros campos (sin nodos)", {
    ...specs[0],
    talent_nodes: `[${(specs[0].spec_talent_nodes ?? []).length}]`,
  });
}
const wanted = String(flags.class ?? "").toLowerCase();
if (wanted) {
  for (const sp of specs.filter((x) => x.playable_class?.name?.toLowerCase() === wanted)) {
    const ns = sp.spec_talent_nodes ?? [];
    const r0 = Math.min(...ns.map((n) => n.display_row));
    const c0 = Math.min(...ns.map((n) => n.display_col));
    const rows = new Map();
    for (const n of ns) {
      const t = n.ranks?.[0]?.tooltip?.talent?.name ?? "?";
      const cell = `${t.replace(/[^A-Za-z]/g, "").slice(0, 8)}${n.ranks?.length ?? 0}`;
      const key = n.display_row - r0;
      rows.set(key, [
        ...(rows.get(key) ?? []),
        { col: n.display_col - c0, cell, lockedBy: n.locked_by },
      ]);
    }
    const lines = [...rows.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(
        ([r, cells]) =>
          `${String(r).padStart(2)} | ${cells
            .sort((a, b) => a.col - b.col)
            .map((c) => `c${c.col}:${c.cell}${c.lockedBy ? "*" : ""}`)
            .join("  ")}`,
      );
    out(
      `${sp.name} (${sp.playable_class.name}): filas desde 0, columnas desde 0 (* = tiene locked_by)`,
      lines.join("\n"),
    );
    const byId = new Map(ns.map((n) => [n.id, n.ranks?.[0]?.tooltip?.talent?.name ?? n.id]));
    out(
      `${sp.name}: dependencias`,
      ns
        .filter((n) => n.locked_by?.length)
        .map(
          (n) =>
            `${byId.get(n.id)} <- ${n.locked_by.map((id) => byId.get(id) ?? `fuera(${id})`).join(", ")}`,
        )
        .join("\n"),
    );
  }
}
console.log("\nRecuerda borrar la carpeta out/ al terminar (retención de datos de la API).");
