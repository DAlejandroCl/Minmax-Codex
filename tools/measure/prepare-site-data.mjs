/**
 * Prepara los datos de la web antes de compilarla (se ejecuta en el despliegue de Vercel).
 *
 *   BNET_CLIENT_ID y BNET_CLIENT_SECRET definidos → descarga los talentos con el probe y genera
 *   apps/web/public/data/talents/. Sin credenciales se omite y la web usa los árboles de ejemplo.
 *
 * Si hay credenciales y algo falla, el build falla a propósito (no se publica una web a medias sin avisar).
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

if (!process.env.BNET_CLIENT_ID || !process.env.BNET_CLIENT_SECRET) {
  console.log(
    "prepare-site-data: sin credenciales de Battle.net; se omite (la web usará datos de ejemplo).",
  );
  process.exit(0);
}

function run(label, command, args, cwd) {
  console.log(`\n▶ ${label}`);
  const r = spawnSync(command, args, { cwd, stdio: "inherit", env: process.env });
  if (r.status !== 0) {
    console.error(`prepare-site-data: falló «${label}» (código ${r.status}).`);
    process.exit(r.status ?? 1);
  }
}

run(
  "Descargar talentos",
  process.execPath,
  ["probe.mjs", "talents"],
  join(here, "..", "api-probe"),
);
run("Generar datos de talentos", process.execPath, ["build-talents.mjs", "--allow-rejected"], here);
