import { useEffect } from "react";

export interface SeoOptions {
  readonly title: string;
  readonly description: string;
  /** Páginas que no deben indexarse (p. ej. el 404). */
  readonly noindex?: boolean;
}

/** Actualiza (sin duplicar) las metaetiquetas que `index.html` declara de forma estática. */
function setMeta(selector: string, attrs: Record<string, string>, content: string): () => void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  const created = el === null;
  if (!el) {
    el = document.createElement("meta");
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.append(el);
  }
  const previous = el.getAttribute("content");
  el.setAttribute("content", content);
  return () => {
    if (created) el.remove();
    else if (previous !== null) el.setAttribute("content", previous);
  };
}

/**
 * Título y descripción por ruta (también los de Open Graph y Twitter).
 * Es una SPA: los rastreadores que no ejecutan JavaScript ven solo lo estático de `index.html`.
 */
export function useSeo({ title, description, noindex = false }: SeoOptions): void {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    const restores = [
      setMeta('meta[name="description"]', { name: "description" }, description),
      setMeta('meta[property="og:title"]', { property: "og:title" }, title),
      setMeta('meta[property="og:description"]', { property: "og:description" }, description),
      setMeta('meta[name="twitter:title"]', { name: "twitter:title" }, title),
      setMeta('meta[name="twitter:description"]', { name: "twitter:description" }, description),
      setMeta('meta[name="robots"]', { name: "robots" }, noindex ? "noindex" : "index, follow"),
    ];
    return () => {
      document.title = previousTitle;
      for (const restore of restores.reverse()) restore();
    };
  }, [title, description, noindex]);
}
