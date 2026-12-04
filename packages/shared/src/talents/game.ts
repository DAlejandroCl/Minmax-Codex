import { z } from "zod";
import type { Normalized } from "../game/normalize.js";
import { TALENT_COLUMNS, TalentTreeSchema, type TalentNode, type TalentTree } from "./talents.js";

const Text = z.string().nullish();

const RawRankSchema = z.looseObject({
  rank: z.number().int().positive(),
  tooltip: z
    .looseObject({
      talent: z.looseObject({ id: z.number().optional(), name: z.string().optional() }).optional(),
      spell_tooltip: z
        .looseObject({
          spell: z
            .looseObject({ id: z.number().optional(), name: z.string().optional() })
            .optional(),
          description: Text,
          cast_time: Text,
          power_cost: Text,
          range: Text,
          cooldown: Text,
        })
        .optional(),
    })
    .optional(),
});

const RawNodeSchema = z.looseObject({
  id: z.number().int().positive(),
  locked_by: z.array(z.number().int()).optional(),
  ranks: z.array(RawRankSchema).min(1),
  display_row: z.number().int(),
  display_col: z.number().int(),
});

/** Detalle de una especialización de `/data/wow/talent-tree/{id}/playable-specialization/{id}`. */
export const RawTalentSpecSchema = z.looseObject({
  id: z.number().int().positive(),
  name: z.string().min(1),
  playable_class: z.looseObject({ id: z.number().int(), name: z.string().min(1) }),
  playable_specialization: z.looseObject({ id: z.number().int().positive(), name: z.string() }),
  spec_talent_nodes: z.array(z.unknown()).min(1),
});

export interface TalentSpec {
  readonly classId: number;
  readonly className: string;
  readonly specId: number;
  readonly tree: TalentTree;
}

/** Correcciones manuales de posición (coordenadas `display_row`/`display_col` de origen) por ID de nodo. */
export type PositionOverrides = ReadonlyMap<number, { readonly row: number; readonly col: number }>;

/** Alto máximo de una rejilla de talentos (Forever usa 7 filas; se deja margen). */
export const MAX_TALENT_ROWS = 10;

/**
 * Correcciones manuales por nombre, con la posición tal como se ve en la rejilla del juego
 * (fila 1–7 de arriba abajo, columna 1–4 de izquierda a derecha). Clave: `Árbol/Talento`,
 * por ejemplo `Marksmanship/Improved Serpent Sting`.
 */
export type GridOverrides = ReadonlyMap<string, { readonly row: number; readonly col: number }>;

export interface SpecContext {
  readonly overrides?: PositionOverrides;
  readonly gridOverrides?: GridOverrides;
  /** Icono por ID de hechizo (de `/data/wow/media/spell/{id}`). */
  readonly icons?: ReadonlyMap<number, string>;
}

const clean = (v: string | null | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

type RawNode = z.infer<typeof RawNodeSchema>;

const nameOf = (n: RawNode): string | undefined => {
  const first = n.ranks[0]?.tooltip;
  return clean(first?.talent?.name) ?? clean(first?.spell_tooltip?.spell?.name);
};

/** Inicio de la ventana de `span` valores consecutivos que contiene más elementos (empate: la más baja). */
function bestWindow(values: readonly number[], span: number): number {
  let best = Math.min(...values);
  let bestCount = -1;
  for (const start of [...new Set(values)].sort((a, b) => a - b)) {
    const count = values.filter((v) => v >= start && v < start + span).length;
    if (count > bestCount) {
      best = start;
      bestCount = count;
    }
  }
  return best;
}

const idOf = (input: unknown): number | null => {
  const id =
    typeof input === "object" && input !== null ? (input as { id?: unknown }).id : undefined;
  return typeof id === "number" && Number.isInteger(id) ? id : null;
};

/** Convierte el detalle crudo de una especialización en un árbol de dominio. Nunca lanza. */
export function normalizeTalentSpec(input: unknown, ctx: SpecContext = {}): Normalized<TalentSpec> {
  const fail = (reasons: string[]): Normalized<TalentSpec> => ({
    ok: false,
    id: idOf(input),
    reasons,
  });
  const raw = RawTalentSpecSchema.safeParse(input);
  if (!raw.success)
    return fail(raw.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`));

  const warnings: string[] = [];
  const nodes: z.infer<typeof RawNodeSchema>[] = [];
  const problems: string[] = [];
  for (const [i, n] of raw.data.spec_talent_nodes.entries()) {
    const parsed = RawNodeSchema.safeParse(n);
    if (parsed.success) nodes.push(parsed.data);
    else problems.push(`nodo ${i}: ${parsed.error.issues.map((x) => x.message).join("; ")}`);
  }
  if (problems.length > 0) return fail(problems);

  // Correcciones manuales y selección de la ventana de rejilla con más nodos (el origen trae valores atípicos).
  const placed: RawNode[] = nodes.map((n) => {
    const o = ctx.overrides?.get(n.id);
    return o ? { ...n, display_row: o.row, display_col: o.col } : n;
  });
  // Las correcciones por nombre no cuentan para elegir la ventana: se colocan después dentro de ella.
  const treeName = clean(raw.data.name) ?? raw.data.playable_specialization.name;
  const gridOf = (n: RawNode) => ctx.gridOverrides?.get(`${treeName}/${nameOf(n) ?? ""}`);
  const free = placed.filter((n) => gridOf(n) === undefined);
  const basis = free.length > 0 ? free : placed;
  const row0 = bestWindow(
    basis.map((n) => n.display_row),
    MAX_TALENT_ROWS,
  );
  const col0 = bestWindow(
    basis.map((n) => n.display_col),
    TALENT_COLUMNS,
  );
  const incomplete: string[] = [];
  const inside = placed
    .map((n) => {
      const g = gridOf(n);
      return g ? { ...n, display_row: row0 + g.row - 1, display_col: col0 + g.col - 1 } : n;
    })
    .filter((n) => {
      const fits =
        n.display_row >= row0 &&
        n.display_row < row0 + MAX_TALENT_ROWS &&
        n.display_col >= col0 &&
        n.display_col < col0 + TALENT_COLUMNS;
      if (!fits) {
        const label = nameOf(n) ?? String(n.id);
        incomplete.push(label);
        warnings.push(
          `${label} [${n.id}] excluido: posición fuera de la rejilla (display_row ${n.display_row}, display_col ${n.display_col}; ventana: fila ${row0}+, col ${col0}+)`,
        );
      }
      return fits;
    });
  if (inside.length === 0) return fail(["ningún nodo cabe en la rejilla"]);
  const known = new Set(inside.map((n) => n.id));
  const rowOf = new Map(inside.map((n) => [n.id, n.display_row]));

  // Prerrequisitos: el origen a veces los orienta al revés. Un prerrequisito nunca queda por debajo de su talento.
  const lockOf = new Map<number, number>();
  for (const n of inside) {
    const locks = n.locked_by ?? [];
    const inLocks = locks.filter((id) => known.has(id));
    if (inLocks.length < locks.length)
      warnings.push(`nodo ${n.id}: prerrequisito excluido o de otra especialización (ignorado)`);
    for (const id of inLocks) {
      const below = (rowOf.get(id) ?? 0) > n.display_row;
      const [from, to] = below ? [n.id, id] : [id, n.id];
      if (below)
        warnings.push(
          `nodo ${to}: prerrequisito invertido en el origen; se orienta de ${from} a ${to}`,
        );
      if (lockOf.has(to)) warnings.push(`nodo ${to}: varios prerrequisitos; se usa el primero`);
      else lockOf.set(to, from);
    }
  }

  const out: TalentNode[] = [];
  for (const n of inside) {
    const first = n.ranks[0]?.tooltip;
    const name = nameOf(n);
    if (name === undefined) return fail([`nodo ${n.id}: sin nombre`]);
    if (!n.ranks.every((r, i) => r.rank === i + 1))
      return fail([`nodo ${n.id}: los rangos no son consecutivos desde 1`]);

    const spellId = first?.spell_tooltip?.spell?.id;
    const icon = spellId === undefined ? undefined : ctx.icons?.get(spellId);
    const ranks = n.ranks.map((r) => {
      const t = r.tooltip?.spell_tooltip;
      const castTime = clean(t?.cast_time);
      const powerCost = clean(t?.power_cost);
      const range = clean(t?.range);
      const cooldown = clean(t?.cooldown);
      return {
        description: clean(t?.description) ?? "",
        ...(castTime === undefined ? {} : { castTime }),
        ...(powerCost === undefined ? {} : { powerCost }),
        ...(range === undefined ? {} : { range }),
        ...(cooldown === undefined ? {} : { cooldown }),
      };
    });
    const requires = lockOf.get(n.id);
    out.push({
      id: String(n.id),
      name,
      row: n.display_row - row0,
      col: n.display_col - col0,
      maxRank: n.ranks.length,
      ...(requires === undefined ? {} : { requires: String(requires) }),
      ...(spellId === undefined ? {} : { spellId }),
      ...(icon === undefined ? {} : { iconUrl: icon }),
      ranks,
    });
  }

  const tree = TalentTreeSchema.safeParse({
    id: String(raw.data.playable_specialization.id),
    name: clean(raw.data.name) ?? raw.data.playable_specialization.name,
    nodes: out,
    ...(incomplete.length > 0 ? { incomplete } : {}),
  });
  if (!tree.success)
    return fail(tree.error.issues.map((i) => `${i.path.join(".") || "(árbol)"}: ${i.message}`));

  return {
    ok: true,
    value: {
      classId: raw.data.playable_class.id,
      className: raw.data.playable_class.name,
      specId: raw.data.playable_specialization.id,
      tree: tree.data,
    },
    warnings,
  };
}
