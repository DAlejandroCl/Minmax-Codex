import {
  decrease,
  increase,
  pointsAtLevel,
  rankOf,
  requiredPointsForRow,
  rowProgress,
  spentTotal,
  whyCannotDecrease,
  whyCannotIncrease,
  type BlockReason,
  type TalentAllocation,
  type TalentNode,
  type TalentTree,
} from "@minmax-codex/shared";
import { useId, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  readonly trees: readonly TalentTree[];
  readonly level: number;
  /** Asignación aplicada al personaje (la que viene del snapshot). */
  readonly applied: TalentAllocation;
}

type NodeState = "maxed" | "available" | "locked";

function NodeIcon({ node, dim }: { node: TalentNode; dim: boolean }) {
  const [failed, setFailed] = useState(false);
  if (node.iconUrl && !failed) {
    return (
      <img
        src={node.iconUrl}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        className={`h-full w-full rounded-[2px] object-cover ${dim ? "opacity-60" : ""}`}
      />
    );
  }
  return (
    <span aria-hidden="true" className="text-xs font-bold">
      {node.name.slice(0, 2)}
    </span>
  );
}

interface ActiveNode {
  readonly tree: TalentTree;
  readonly node: TalentNode;
}

function Tooltip({
  active,
  draft,
  left,
}: {
  active: ActiveNode | null;
  draft: TalentAllocation;
  left: number;
}) {
  const { t } = useTranslation();
  if (!active) return <p className="text-muted">{t("talents.hint")}</p>;
  const { tree, node } = active;
  const rank = rankOf(draft, node.id);
  const current = node.ranks?.[Math.max(0, rank - 1)];
  const next = rank > 0 && rank < node.maxRank ? node.ranks?.[rank] : undefined;
  const info = current ?? node.ranks?.[0];
  const req = node.requires ? tree.nodes.find((n) => n.id === node.requires) : undefined;
  const why = whyCannotIncrease(tree, draft, node.id, left);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-lg font-bold text-gold">{node.name}</p>
      <p className="text-sm">{t("talents.rankOf", { rank, max: node.maxRank })}</p>
      {info && (
        <>
          <p className="flex flex-wrap gap-x-6 text-sm text-muted">
            {info.powerCost && <span>{info.powerCost}</span>}
            {info.range && <span>{info.range}</span>}
            {info.castTime && <span>{info.castTime}</span>}
            {info.cooldown && <span>{info.cooldown}</span>}
          </p>
          <p>{info.description || t("talents.noDescription")}</p>
        </>
      )}
      {next && (
        <p className="mt-1">
          <span className="text-gold">{t("talents.nextRank")}: </span>
          {next.description}
        </p>
      )}
      {why === "row-locked" && (
        <p className="text-danger">
          {t("talents.needsPoints", { points: requiredPointsForRow(node.row), tree: tree.name })}
        </p>
      )}
      {req && rankOf(draft, req.id) < req.maxRank && (
        <p className="text-danger">{t("talents.needsTalent", { name: req.name })}</p>
      )}
      {why === null && <p className="text-q-uncommon">{t("talents.clickToLearn")}</p>}
    </div>
  );
}

function TreeView({
  tree,
  accent,
  draft,
  left,
  onChange,
  onBlocked,
  onActive,
}: {
  tree: TalentTree;
  accent: number;
  draft: TalentAllocation;
  left: number;
  onChange: (next: TalentAllocation) => void;
  onBlocked: (reason: BlockReason) => void;
  onActive: (a: ActiveNode | null) => void;
}) {
  const { t } = useTranslation();
  const rows = Math.max(...tree.nodes.map((n) => n.row)) + 1;
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));

  const add = (n: TalentNode) => {
    const why = whyCannotIncrease(tree, draft, n.id, left);
    if (why) onBlocked(why);
    else onChange(increase(tree, draft, n.id, left));
  };
  const remove = (n: TalentNode) => {
    const why = whyCannotDecrease(tree, draft, n.id);
    if (why) onBlocked(why);
    else onChange(decrease(tree, draft, n.id));
  };
  const stateOf = (n: TalentNode): NodeState => {
    if (rankOf(draft, n.id) >= n.maxRank) return "maxed";
    return whyCannotIncrease(tree, draft, n.id, 1) === null ? "available" : "locked";
  };
  const specIcon = tree.nodes.find((n) => n.iconUrl)?.iconUrl;
  const progress = rowProgress(tree, draft);
  const spent = progress.spent;

  return (
    <section aria-label={tree.name} data-accent={accent % 3} className="talent-tree min-w-0">
      <h3 className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2 text-lg font-bold">
        <span className="flex items-center gap-2">
          {specIcon && (
            <img
              src={specIcon}
              alt=""
              width={28}
              height={28}
              referrerPolicy="no-referrer"
              draggable={false}
              className="h-7 w-7 rounded-full border border-line-strong object-cover"
            />
          )}
          {tree.name}
        </span>
        <span className="font-sans text-sm font-normal text-gold tabular-nums">
          {t("talents.treePoints", { count: spent })}
        </span>
      </h3>
      <p className="-mt-2 mb-3 text-right text-xs text-muted">
        {progress.pointsToNextRow === null
          ? t("talents.allRowsOpen")
          : t("talents.nextRowIn", { count: progress.pointsToNextRow })}
      </p>
      {tree.incomplete && (
        <p role="note" className="mb-2 text-sm text-danger">
          {t("talents.incomplete", { names: tree.incomplete.join(", ") })}
        </p>
      )}
      <div
        className="relative grid justify-center gap-x-3 gap-y-4"
        style={{
          gridTemplateColumns: "repeat(4, 3.25rem)",
          gridTemplateRows: `repeat(${rows}, 3.25rem)`,
        }}
      >
        {tree.nodes.map((n) => {
          const req = n.requires ? byId.get(n.requires) : undefined;
          if (!req) return null;
          const met = rankOf(draft, req.id) >= req.maxRank;
          if (req.col === n.col && req.row < n.row)
            return (
              <span
                key={`arrow-${n.id}`}
                aria-hidden="true"
                data-met={met}
                className="talent-link z-0 w-1 justify-self-center"
                style={{ gridColumn: n.col + 1, gridRow: `${req.row + 1} / ${n.row + 1}` }}
              />
            );
          if (req.row === n.row)
            return (
              <span
                key={`arrow-${n.id}`}
                aria-hidden="true"
                data-met={met}
                className="talent-link z-0 h-1 self-center"
                style={{
                  gridRow: n.row + 1,
                  gridColumn: `${Math.min(req.col, n.col) + 1} / ${Math.max(req.col, n.col) + 2}`,
                }}
              />
            );
          return null;
        })}
        {tree.nodes.map((n) => {
          const rank = rankOf(draft, n.id);
          const state = stateOf(n);
          const req = n.requires ? byId.get(n.requires) : undefined;
          const label =
            t("talents.node", { name: n.name, rank, max: n.maxRank }) +
            `, ${t(`talents.state.${state}`)}` +
            (req ? `. ${t("talents.requires", { name: req.name })}` : "");
          const show = () => onActive({ tree, node: n });
          return (
            <button
              key={n.id}
              type="button"
              aria-label={label}
              style={{ gridColumn: n.col + 1, gridRow: n.row + 1 }}
              data-state={state}
              className="talent-node z-10"
              onClick={() => add(n)}
              onMouseEnter={show}
              onFocus={show}
              onMouseLeave={() => onActive(null)}
              onBlur={() => onActive(null)}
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
              <NodeIcon node={n} dim={state === "locked"} />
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
    </section>
  );
}

export function TalentTrees({ trees, level, applied }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<TalentAllocation>(applied);
  const [saved, setSaved] = useState<TalentAllocation>(applied);
  const [message, setMessage] = useState("");
  const [active, setActive] = useState<ActiveNode | null>(null);
  const hintId = useId();

  const total = pointsAtLevel(level);
  const left = total - spentTotal(trees, draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const change = (next: TalentAllocation) => {
    setDraft(next);
    setMessage("");
  };

  return (
    <div className="flex flex-col gap-4" aria-describedby={hintId}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={t("talents.tablist")} className="flex gap-2">
          <button type="button" role="tab" aria-selected="true" className="btn btn-primary">
            {t("talents.primary")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="false"
            aria-disabled="true"
            className="btn opacity-60"
          >
            {t("talents.secondaryLocked")}
          </button>
        </div>
        <p aria-live="polite" className="text-lg">
          {t("talents.unspent")}:{" "}
          <strong className="text-2xl text-gold tabular-nums">{left}</strong>
        </p>
      </div>
      <div className="grid min-w-0 gap-4 md:grid-cols-3">
        {trees.map((tree, i) => (
          <TreeView
            key={tree.id}
            tree={tree}
            accent={i}
            draft={draft}
            left={left}
            onChange={change}
            onBlocked={(reason) => setMessage(t(`talents.blocked.${reason}`))}
            onActive={setActive}
          />
        ))}
      </div>
      <section id={hintId} aria-label={t("talents.detail")} className="game-tooltip min-h-32 p-4">
        <Tooltip active={active} draft={draft} left={left} />
      </section>
      <p role="status" className="min-h-6 text-sm">
        {message}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!dirty}
          onClick={() => {
            setSaved(draft);
            setMessage(t("talents.applied"));
          }}
        >
          {t("talents.apply")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!dirty}
          onClick={() => {
            setDraft(saved);
            setMessage("");
          }}
        >
          {t("talents.reset")}
        </button>
      </div>
    </div>
  );
}
