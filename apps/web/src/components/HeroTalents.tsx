import {
  decrease,
  increase,
  rankOf,
  whyCannotDecrease,
  whyCannotIncrease,
  type TalentAllocation,
  type TalentNode,
  type TalentTree,
} from "@minmax-codex/shared";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";

const TOTAL_POINTS = 12;

/** Árbol mínimo con las mismas reglas que el real: filas que se abren con 5 puntos y prerrequisitos. */
const DEMO_TREE: TalentTree = {
  id: "demo",
  name: "demo",
  nodes: [
    { id: "a", name: "a", row: 0, col: 0, maxRank: 3 },
    { id: "b", name: "b", row: 0, col: 1, maxRank: 2 },
    { id: "c", name: "c", row: 0, col: 3, maxRank: 5 },
    { id: "d", name: "d", row: 1, col: 0, maxRank: 3, requires: "a" },
    { id: "e", name: "e", row: 1, col: 1, maxRank: 2, requires: "b" },
    { id: "f", name: "f", row: 1, col: 3, maxRank: 2 },
    { id: "g", name: "g", row: 2, col: 0, maxRank: 1, requires: "d" },
  ],
};

type NodeState = "maxed" | "available" | "locked";

/** Demo interactiva de la portada: usa la misma lógica de talentos que el armory. */
export function HeroTalents() {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<TalentAllocation>({});
  const spent = DEMO_TREE.nodes.reduce((n, node) => n + rankOf(draft, node.id), 0);
  const left = TOTAL_POINTS - spent;

  const stateOf = (n: TalentNode): NodeState => {
    if (rankOf(draft, n.id) >= n.maxRank) return "maxed";
    return whyCannotIncrease(DEMO_TREE, draft, n.id, left) === null ? "available" : "locked";
  };
  const add = (n: TalentNode) => {
    if (whyCannotIncrease(DEMO_TREE, draft, n.id, left) === null)
      setDraft(increase(DEMO_TREE, draft, n.id, left));
  };
  const remove = (n: TalentNode) => {
    if (whyCannotDecrease(DEMO_TREE, draft, n.id) === null)
      setDraft(decrease(DEMO_TREE, draft, n.id));
  };
  const byId = new Map(DEMO_TREE.nodes.map((n) => [n.id, n]));
  const rows = 3;

  return (
    <section aria-labelledby="hero-demo" data-accent="1" className="talent-tree max-w-sm">
      <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 id="hero-demo" className="text-lg font-bold">
          {t("home.demo.title")}
        </h2>
        <p aria-live="polite" className="text-sm text-muted">
          {t("home.demo.left")}: <strong className="text-gold tabular-nums">{left}</strong>
        </p>
      </div>
      <div
        className="relative mb-3 grid justify-center gap-x-3 gap-y-4 py-2"
        style={{
          gridTemplateColumns: "repeat(4, 3.25rem)",
          gridTemplateRows: `repeat(${rows}, 3.25rem)`,
        }}
      >
        {DEMO_TREE.nodes.map((n) => {
          const req = n.requires ? byId.get(n.requires) : undefined;
          if (!req) return null;
          return (
            <span
              key={`link-${n.id}`}
              aria-hidden="true"
              data-met={rankOf(draft, req.id) >= req.maxRank}
              className="talent-link z-0 w-1 justify-self-center"
              style={{ gridColumn: n.col + 1, gridRow: `${req.row + 1} / ${n.row + 1}` }}
            />
          );
        })}
        {DEMO_TREE.nodes.map((n) => {
          const rank = rankOf(draft, n.id);
          const state = stateOf(n);
          const name = t(`home.demo.nodes.${n.id}`);
          return (
            <button
              key={n.id}
              type="button"
              aria-label={t("home.demo.node", { name, rank, max: n.maxRank })}
              data-state={state}
              style={{ gridColumn: n.col + 1, gridRow: n.row + 1 }}
              className="talent-node z-10"
              onClick={() => add(n)}
              onContextMenu={(e: MouseEvent) => {
                e.preventDefault();
                remove(n);
              }}
              onKeyDown={(e: KeyboardEvent) => {
                if (["Backspace", "Delete", "-"].includes(e.key)) {
                  e.preventDefault();
                  remove(n);
                }
              }}
            >
              <span aria-hidden="true" className="text-sm font-bold">
                {name.slice(0, 2)}
              </span>
              <span
                aria-hidden="true"
                className={`talent-rank ${
                  rank >= n.maxRank ? "text-gold" : rank > 0 ? "text-q-uncommon" : "text-muted"
                }`}
              >
                {rank}/{n.maxRank}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted">{t("home.demo.hint")}</p>
      <button
        type="button"
        className="btn mt-3 text-sm"
        disabled={spent === 0}
        onClick={() => setDraft({})}
      >
        {t("home.demo.reset")}
      </button>
    </section>
  );
}
