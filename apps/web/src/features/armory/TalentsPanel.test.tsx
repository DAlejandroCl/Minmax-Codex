import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { TalentsPanel } from "./TalentsPanel";

const node = (
  id: string,
  name: string,
  row: number,
  col: number,
  maxRank: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  name,
  row,
  col,
  maxRank,
  ranks: Array.from({ length: maxRank }, (_, i) => ({
    description: `${name}: efecto del rango ${i + 1}`,
    castTime: "Pasivo",
  })),
  ...extra,
});

const classFile = {
  classId: 4,
  className: "Clase X",
  specs: [
    {
      specId: 1,
      tree: {
        id: "1",
        name: "Primera",
        nodes: [
          node("a", "Alfa", 0, 0, 3, { iconUrl: "https://cdn.example/alfa.jpg" }),
          node("b", "Beta", 1, 0, 2, { requires: "a" }),
        ],
      },
    },
    { specId: 2, tree: { id: "2", name: "Segunda", nodes: [node("c", "Gamma", 0, 1, 1)] } },
  ],
};
const index = [
  { slug: "rogue", classId: 4, className: "Clase X", specs: ["Primera", "Segunda"] },
  { slug: "mage", classId: 8, className: "Clase Y", specs: ["Primera"] },
];

function mockFetch(routes: Record<string, unknown | (() => Response)>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const hit = Object.entries(routes).find(([k]) => url.endsWith(k));
      if (!hit) return new Response("<html></html>", { status: 200 });
      const v = hit[1];
      return typeof v === "function" ? (v as () => Response)() : Response.json(v);
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("TalentsPanel", () => {
  it("carga los talentos reales de la clase y permite elegir otra", async () => {
    mockFetch({
      "index.json": index,
      "rogue.json": classFile,
      "mage.json": { ...classFile, className: "Clase Y" },
    });
    render(<TalentsPanel initialClass="rogue" level={45} />);
    expect(await screen.findByRole("region", { name: "Primera" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Segunda" })).toBeInTheDocument();
    expect(screen.getByText("Talentos sin gastar:").parentElement).toHaveTextContent("36");
    const select = screen.getByRole("combobox", { name: "Clase" });
    expect(within(select).getAllByRole("option")).toHaveLength(2);
    await userEvent.selectOptions(select, "mage");
    expect(await screen.findByRole("region", { name: "Primera" })).toBeInTheDocument();
  });

  it("muestra el icono y un tooltip con la descripción al enfocar un talento", async () => {
    mockFetch({ "index.json": index, "rogue.json": classFile });
    const { container } = render(<TalentsPanel initialClass="rogue" level={45} />);
    const alfa = await screen.findByRole("button", { name: /^Alfa, rango 0 de 3/ });
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn.example/alfa.jpg",
    );
    await act(async () => alfa.focus());
    const detail = screen.getByRole("region", { name: "Detalle del talento" });
    expect(within(detail).getByText("Alfa")).toBeInTheDocument();
    expect(within(detail).getByText("Alfa: efecto del rango 1")).toBeInTheDocument();
    expect(within(detail).getByText("Clic para aprender")).toBeInTheDocument();
  });

  it("el tooltip explica los requisitos de un talento bloqueado", async () => {
    mockFetch({ "index.json": index, "rogue.json": classFile });
    render(<TalentsPanel initialClass="rogue" level={45} />);
    const beta = await screen.findByRole("button", { name: /^Beta, rango 0 de 2/ });
    await userEvent.hover(beta);
    const detail = screen.getByRole("region", { name: "Detalle del talento" });
    expect(within(detail).getByText("Requiere Alfa al máximo")).toBeInTheDocument();
  });

  it("avisa de los árboles incompletos y admite prerrequisitos en la misma fila", async () => {
    const file = {
      ...classFile,
      specs: [
        {
          specId: 1,
          tree: {
            id: "1",
            name: "Primera",
            incomplete: ["Lejos"],
            nodes: [node("a", "Alfa", 0, 0, 1), node("b", "Beta", 0, 1, 1, { requires: "a" })],
          },
        },
      ],
    };
    mockFetch({ "index.json": index, "rogue.json": file });
    render(<TalentsPanel initialClass="rogue" level={45} />);
    expect(await screen.findByText(/Árbol incompleto: faltan Lejos/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Beta, rango 0 de 1, bloqueado/ }),
    ).toBeInTheDocument();
  });

  it("sin datos generados muestra árboles de ejemplo con el aviso", async () => {
    mockFetch({});
    render(<TalentsPanel initialClass="rogue" level={45} />);
    expect(await screen.findByText(/Aún no hay datos reales de talentos/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Estudio" })).toBeInTheDocument();
  });

  it("datos que no cumplen el esquema muestran un error, no árboles rotos", async () => {
    mockFetch({
      "index.json": index,
      "rogue.json": {
        classId: 4,
        className: "X",
        specs: [{ specId: 1, tree: { id: "1", name: "", nodes: [] } }],
      },
    });
    render(<TalentsPanel initialClass="rogue" level={45} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("no son válidos");
    expect(screen.queryByRole("region", { name: "Primera" })).not.toBeInTheDocument();
  });

  it("no tiene violaciones de accesibilidad", async () => {
    mockFetch({ "index.json": index, "rogue.json": classFile });
    const { container } = render(<TalentsPanel initialClass="rogue" level={45} />);
    await screen.findByRole("region", { name: "Primera" });
    expect(await axe(container)).toHaveNoViolations();
  });
});
