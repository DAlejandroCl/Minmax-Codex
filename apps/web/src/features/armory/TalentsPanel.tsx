import { useState } from "react";
import { useTranslation } from "react-i18next";
import { demoAllocation, demoTrees } from "./demo-talents";
import { useClassTalents } from "./talent-data";
import { TalentTrees } from "./TalentTrees";

interface Props {
  /** Clase inicial (slug de archivo, p. ej. "rogue"). */
  readonly initialClass: string;
  readonly level: number;
}

/** Carga los talentos reales de la clase elegida; si no existen, muestra árboles de ejemplo con un aviso. */
export function TalentsPanel({ initialClass, level }: Props) {
  const { t } = useTranslation();
  const [slug, setSlug] = useState(initialClass);
  const source = useClassTalents(slug);

  return (
    <div className="flex flex-col gap-4">
      {source.status === "ready" && (
        <label className="flex flex-wrap items-center gap-2">
          <span>{t("talents.classLabel")}</span>
          <select className="field w-auto" value={slug} onChange={(e) => setSlug(e.target.value)}>
            {source.classes.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.className}
              </option>
            ))}
          </select>
        </label>
      )}
      {source.status === "loading" && (
        <p role="status" className="text-muted">
          {t("talents.loadingData")}
        </p>
      )}
      {source.status === "missing" && (
        <>
          <p role="note" className="panel p-3 text-sm text-muted">
            {t("talents.dataMissing")}
          </p>
          <TalentTrees trees={demoTrees} level={level} applied={demoAllocation} />
        </>
      )}
      {source.status === "invalid" && (
        <p role="alert" className="panel p-3 text-danger">
          {t("talents.dataInvalid", { detail: source.detail })}
        </p>
      )}
      {source.status === "ready" && (
        <TalentTrees key={slug} trees={source.trees} level={level} applied={{}} />
      )}
    </div>
  );
}
