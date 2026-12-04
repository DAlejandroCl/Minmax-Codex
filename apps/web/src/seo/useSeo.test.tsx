import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSeo } from "./useSeo";

function Page(props: { title: string; description: string; noindex?: boolean }) {
  useSeo(props);
  return null;
}

const meta = (selector: string) => document.head.querySelector(selector)?.getAttribute("content");

describe("useSeo", () => {
  it("fija título, descripción y etiquetas sociales sin duplicarlas", () => {
    const { rerender } = render(<Page title="A" description="Descripción A" />);
    expect(document.title).toBe("A");
    expect(meta('meta[name="description"]')).toBe("Descripción A");
    expect(meta('meta[property="og:title"]')).toBe("A");
    expect(meta('meta[name="twitter:description"]')).toBe("Descripción A");
    rerender(<Page title="B" description="Descripción B" />);
    expect(document.title).toBe("B");
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
  });

  it("marca noindex y lo retira al desmontar", () => {
    const { unmount } = render(<Page title="404" description="x" noindex />);
    expect(meta('meta[name="robots"]')).toBe("noindex");
    unmount();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it("restaura el contenido estático de index.html al desmontar", () => {
    const base = document.createElement("meta");
    base.setAttribute("name", "description");
    base.setAttribute("content", "Estática");
    document.head.append(base);
    const { unmount } = render(<Page title="T" description="Dinámica" />);
    expect(base.getAttribute("content")).toBe("Dinámica");
    unmount();
    expect(base.getAttribute("content")).toBe("Estática");
    base.remove();
  });
});
