import { describe, expect, it } from "vitest";
import { normalizeTalentSpec } from "./game.js";

const rank = (n: number, name: string, spellId: number, extra: Record<string, unknown> = {}) => ({
  rank: n,
  tooltip: {
    talent: { id: spellId * 10, name },
    spell_tooltip: {
      spell: { id: spellId, name },
      description: `Texto ${name} ${n}`,
      cast_time: "Passive",
      power_cost: null,
      ...extra,
    },
  },
});

const node = (
  id: number,
  name: string,
  row: number,
  col: number,
  ranks = 1,
  lockedBy?: number[],
) => ({
  id,
  node_type: { id: 0, type: "ACTIVE" },
  ranks: Array.from({ length: ranks }, (_, i) => rank(i + 1, name, id + 1000)),
  display_row: row,
  display_col: col,
  raw_position_x: col * 600,
  raw_position_y: row * 600,
  ...(lockedBy ? { locked_by: lockedBy } : {}),
});

/** Especialización sintética con la forma de la API de Forever (filas/columnas con desplazamiento). */
const spec = (nodes: unknown[] = []) => ({
  id: 9001,
  name: "Ejemplar",
  playable_class: { id: 4, name: "Clase X" },
  playable_specialization: { id: 77, name: "Ejemplar" },
  spec_talent_nodes: nodes.length
    ? nodes
    : [
        node(1, "Alfa", 4, 10, 3),
        node(2, "Beta", 4, 11, 2),
        node(3, "Gamma", 5, 10, 1),
        node(4, "Delta", 7, 10, 1, [3]),
      ],
});

describe("normalizeTalentSpec", () => {
  it("normaliza filas y columnas a partir de 0 y conserva rangos y dependencias", () => {
    const r = normalizeTalentSpec(spec());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ classId: 4, className: "Clase X", specId: 77 });
    const nodes = r.value.tree.nodes;
    expect(nodes.map((n) => [n.name, n.row, n.col, n.maxRank])).toEqual([
      ["Alfa", 0, 0, 3],
      ["Beta", 0, 1, 2],
      ["Gamma", 1, 0, 1],
      ["Delta", 3, 0, 1],
    ]);
    expect(nodes[3]?.requires).toBe("3");
    expect(nodes[0]?.ranks?.[1]?.description).toBe("Texto Alfa 2");
    expect(nodes[0]?.ranks?.[0]?.castTime).toBe("Passive");
    expect(nodes[0]?.ranks?.[0]).not.toHaveProperty("powerCost");
  });

  it("asocia el icono por ID de hechizo", () => {
    const icons = new Map([[1001, "https://cdn.example/alfa.jpg"]]);
    const r = normalizeTalentSpec(spec(), { icons });
    expect(r.ok && r.value.tree.nodes[0]?.iconUrl).toBe("https://cdn.example/alfa.jpg");
    expect(r.ok && r.value.tree.nodes[1]).not.toHaveProperty("iconUrl");
  });

  it("avisa de prerrequisitos fuera de la especialización y los ignora", () => {
    const r = normalizeTalentSpec(spec([node(1, "A", 1, 1), node(2, "B", 3, 1, 1, [999])]));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.warnings.join()).toMatch(/otra especialización/);
    expect(r.value.tree.nodes[1]).not.toHaveProperty("requires");
  });

  it("acepta un prerrequisito en la misma fila (flecha horizontal)", () => {
    const r = normalizeTalentSpec(spec([node(1, "Mind", 2, 5), node(2, "Improved", 2, 6, 1, [1])]));
    expect(r.ok && r.value.tree.nodes[1]).toMatchObject({ row: 0, col: 1, requires: "1" });
  });

  it("orienta de arriba abajo un prerrequisito invertido en el origen y avisa", () => {
    // El nodo 1 (fila 1) dice estar bloqueado por el 2 (fila 2): en realidad 2 depende de 1.
    const r = normalizeTalentSpec(spec([node(1, "Arriba", 1, 3, 1, [2]), node(2, "Abajo", 2, 3)]));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [arriba, abajo] = r.value.tree.nodes;
    expect(arriba).not.toHaveProperty("requires");
    expect(abajo?.requires).toBe("1");
    expect(r.warnings.join()).toMatch(/invertido/);
  });

  it("excluye un nodo con posición atípica, lo anota como incompleto y conserva el resto", () => {
    const r = normalizeTalentSpec(
      spec([
        node(1, "A", 1, 14),
        node(2, "B", 1, 15),
        node(3, "C", 2, 14),
        node(4, "Lejos", 7, 170, 1, [3]),
      ]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tree.nodes.map((n) => n.name)).toEqual(["A", "B", "C"]);
    expect(r.value.tree.incomplete).toEqual(["Lejos"]);
    expect(r.warnings.join()).toMatch(/Lejos \[4\] excluido/);
  });

  it("un nodo atípico por debajo de la ventana tampoco desplaza al resto", () => {
    const r = normalizeTalentSpec(
      spec([node(1, "Raro", 1, 1), node(2, "A", 1, 14), node(3, "B", 2, 15), node(4, "C", 3, 16)]),
    );
    expect(r.ok && r.value.tree.nodes.map((n) => [n.name, n.col])).toEqual([
      ["A", 0],
      ["B", 1],
      ["C", 2],
    ]);
  });

  it("una corrección manual de posición recoloca el nodo", () => {
    const nodes = [node(1, "A", 1, 14), node(2, "B", 1, 15), node(4, "Lejos", 7, 170)];
    const r = normalizeTalentSpec(spec(nodes), { overrides: new Map([[4, { row: 3, col: 17 }]]) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tree.incomplete).toBeUndefined();
    expect(r.value.tree.nodes.find((n) => n.name === "Lejos")).toMatchObject({ row: 2, col: 3 });
  });

  it("una corrección por nombre usa la rejilla del juego y no desplaza la ventana", () => {
    const nodes = [node(1, "A", 1, 14), node(2, "B", 2, 15), node(4, "Lejos", 7, 170)];
    const r = normalizeTalentSpec(spec(nodes), {
      gridOverrides: new Map([["Ejemplar/Lejos", { row: 3, col: 4 }]]),
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tree.incomplete).toBeUndefined();
    expect(r.value.tree.nodes.find((n) => n.name === "A")).toMatchObject({ row: 0, col: 0 });
    expect(r.value.tree.nodes.find((n) => n.name === "Lejos")).toMatchObject({ row: 2, col: 3 });
  });

  it.each([
    ["no es un objeto", null],
    ["sin nodos", { ...spec(), spec_talent_nodes: [] }],
    ["sin clase", { ...spec(), playable_class: undefined }],
    ["nodo sin rangos", spec([{ ...node(1, "A", 1, 1), ranks: [] }])],
    [
      "rangos no consecutivos",
      spec([{ ...node(1, "A", 1, 1, 2), ranks: [rank(1, "A", 1), rank(3, "A", 1)] }]),
    ],
    ["nodo sin nombre", spec([{ ...node(1, "A", 1, 1), ranks: [{ rank: 1 }] }])],
    ["celda repetida", spec([node(1, "A", 1, 1), node(2, "B", 1, 1)])],
    ["fila no numérica", spec([{ ...node(1, "A", 1, 1), display_row: "x" }])],
  ])("rechaza: %s", (_label, input) => {
    const r = normalizeTalentSpec(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.length).toBeGreaterThan(0);
  });

  it("fuzz: nunca lanza ante entradas corruptas", () => {
    let seed = 11;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
    const junk = [null, undefined, "x", 0, -1, [], {}, NaN, true, { id: "a" }];
    const mutate = (v: unknown, depth = 0): unknown => {
      if (Array.isArray(v))
        return v.map((x) =>
          rnd() < 0.15 ? junk[Math.floor(rnd() * junk.length)] : mutate(x, depth + 1),
        );
      if (v && typeof v === "object") {
        const o: Record<string, unknown> = {};
        for (const [k, x] of Object.entries(v)) {
          if (rnd() < 0.1) continue;
          o[k] = rnd() < 0.1 ? junk[Math.floor(rnd() * junk.length)] : mutate(x, depth + 1);
        }
        return o;
      }
      return v;
    };
    for (let i = 0; i < 2000; i++) {
      expect(() => normalizeTalentSpec(mutate(spec()))).not.toThrow();
    }
  });
});
