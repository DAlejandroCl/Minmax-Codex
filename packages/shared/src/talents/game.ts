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

export interface SpecContext {
  /** Icono por ID de hechizo (de `/data/wow/media/spell/{id}`). */
  readonly icons?: ReadonlyMap<number, string>;
}

const clean = (v: string | null | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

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

  const row0 = Math.min(...nodes.map((n) => n.display_row));
  const col0 = Math.min(...nodes.map((n) => n.display_col));
  const known = new Set(nodes.map((n) => n.id));

  const out: TalentNode[] = [];
  for (const n of nodes) {
    const first = n.ranks[0]?.tooltip;
    const name = clean(first?.talent?.name) ?? clean(first?.spell_tooltip?.spell?.name);
    if (name === undefined) return fail([`nodo ${n.id}: sin nombre`]);
    if (!n.ranks.every((r, i) => r.rank === i + 1))
      return fail([`nodo ${n.id}: los rangos no son consecutivos desde 1`]);
    const col = n.display_col - col0;
    if (col >= TALENT_COLUMNS)
      return fail([
        `${name} [${n.id}]: columna ${col} fuera de la rejilla de ${TALENT_COLUMNS} (display_row ${n.display_row}, display_col ${n.display_col}; mínimos de la especialización: fila ${row0}, col ${col0})`,
      ]);

    const locks = n.locked_by ?? [];
    const insideLocks = locks.filter((id) => known.has(id));
    if (insideLocks.length < locks.length)
      warnings.push(`nodo ${n.id}: prerrequisito fuera de esta especialización (ignorado)`);
    if (insideLocks.length > 1)
      warnings.push(`nodo ${n.id}: varios prerrequisitos; se usa el primero`);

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
    const requires = insideLocks[0];
    out.push({
      id: String(n.id),
      name,
      row: n.display_row - row0,
      col,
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
