import { TalentTreeSchema, type TalentTree } from "@minmax-codex/shared";
import { useEffect, useState } from "react";
import { z } from "zod";

const ClassTalentsSchema = z.object({
  classId: z.number().int(),
  className: z.string().min(1),
  specs: z.array(z.object({ specId: z.number().int(), tree: TalentTreeSchema })).min(1),
});
export type ClassTalents = z.infer<typeof ClassTalentsSchema>;

const IndexSchema = z.array(
  z.object({
    slug: z.string().min(1),
    classId: z.number().int(),
    className: z.string().min(1),
    specs: z.array(z.string()),
  }),
);
export type ClassIndexEntry = z.infer<typeof IndexSchema>[number];

export type TalentSource =
  | { readonly status: "loading" }
  /** Datos reales cargados. */
  | {
      readonly status: "ready";
      readonly classes: readonly ClassIndexEntry[];
      readonly trees: readonly TalentTree[];
    }
  /** Los datos generados no existen: se usan árboles de ejemplo. */
  | { readonly status: "missing" }
  /** Los datos existen pero no cumplen el esquema. */
  | { readonly status: "invalid"; readonly detail: string };

class MissingError extends Error {}

async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new MissingError(String(e));
  }
  if (!res.ok) throw new MissingError(`HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    // Con el fallback de la SPA, un archivo inexistente devuelve index.html (no JSON).
    throw new MissingError("la respuesta no es JSON");
  }
}

const base = (): string => import.meta.env.BASE_URL.replace(/\/$/, "");

/** Carga el índice de clases y los árboles de la clase pedida desde `/data/talents/` (generados con build-talents). */
export function useClassTalents(slug: string): TalentSource {
  const [state, setState] = useState<{ slug: string; source: TalentSource } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      try {
        const [index, data] = await Promise.all([
          getJson(`${base()}/data/talents/index.json`, ctrl.signal),
          getJson(`${base()}/data/talents/${slug}.json`, ctrl.signal),
        ]);
        const classes = IndexSchema.parse(index);
        const parsed = ClassTalentsSchema.parse(data);
        setState({
          slug,
          source: { status: "ready", classes, trees: parsed.specs.map((s) => s.tree) },
        });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setState({
          slug,
          source:
            e instanceof MissingError
              ? { status: "missing" }
              : {
                  status: "invalid",
                  detail: e instanceof Error ? e.message.slice(0, 300) : "error",
                },
        });
      }
    })();
    return () => ctrl.abort();
  }, [slug]);

  return state?.slug === slug ? state.source : { status: "loading" };
}
