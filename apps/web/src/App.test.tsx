import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { App } from "./App";

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe("rutas", () => {
  it("la portada enlaza a la calculadora y navega sin recargar", async () => {
    renderAt("/");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Saca el máximo a tu personaje de WoW Forever",
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("link", { name: "Abrir la calculadora de profesiones" }),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Calculadora de subida de profesión" }),
    ).toBeInTheDocument();
  });

  it("al navegar, el foco pasa al contenido principal", async () => {
    renderAt("/");
    await userEvent.click(
      screen.getByRole("link", { name: "Abrir la calculadora de profesiones" }),
    );
    await screen.findByRole("heading", { level: 1, name: "Calculadora de subida de profesión" });
    expect(document.getElementById("contenido")).toHaveFocus();
  });

  it("una ruta desconocida muestra la página 404 con salida a la portada", async () => {
    renderAt("/no-existe");
    expect(
      screen.getByRole("heading", { level: 1, name: "Página no encontrada" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Volver al inicio" }));
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Saca el máximo a tu personaje de WoW Forever",
      }),
    ).toBeInTheDocument();
  });

  it("cambiar de idioma traduce la portada y actualiza el atributo lang", async () => {
    renderAt("/");
    await userEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(
      screen.getByRole("link", { name: "Open the profession calculator" }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });

  it("la cabecera enlaza a cada herramienta y marca la página actual", async () => {
    renderAt("/armory");
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(nav).getByRole("link", { name: "Armory" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Calculadora" })).not.toHaveAttribute(
      "aria-current",
    );
    await userEvent.click(within(nav).getByRole("link", { name: "Calculadora" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Calculadora de subida de profesión" }),
    ).toBeInTheDocument();
  });

  it("el idioma se cambia desde la cabecera en todas las páginas", async () => {
    renderAt("/armory");
    await userEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(await screen.findByRole("region", { name: "Pending upgrades" })).toBeInTheDocument();
  });

  it("la demo de la portada suma y quita puntos y respeta la regla de filas", async () => {
    renderAt("/");
    const left = () => screen.getByText("Puntos sin gastar:").querySelector("strong")?.textContent;
    expect(left()).toBe("12");
    const filo = () => screen.getByRole("button", { name: /^Filo afilado/ });
    const sombra = () => screen.getByRole("button", { name: /^Sombra veloz/ });
    await userEvent.click(sombra());
    expect(left()).toBe("12");
    for (let i = 0; i < 3; i++) await userEvent.click(filo());
    await userEvent.click(screen.getByRole("button", { name: /^Reflejos/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Reflejos/ }));
    await userEvent.click(sombra());
    expect(sombra()).toHaveAccessibleName("Sombra veloz, rango 1 de 3");
    expect(left()).toBe("6");
    await userEvent.pointer({ keys: "[MouseRight]", target: sombra() });
    expect(left()).toBe("7");
    await userEvent.click(screen.getByRole("button", { name: "Reiniciar" }));
    expect(left()).toBe("12");
  });

  it("portada y 404 no tienen violaciones de axe", async () => {
    const home = renderAt("/");
    expect((await axe(home.container)).violations).toEqual([]);
    home.unmount();
    const missing = renderAt("/x");
    expect((await axe(missing.container)).violations).toEqual([]);
  });
});
