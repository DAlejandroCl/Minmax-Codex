import { lazy, useEffect, useRef } from "react";
import { Route, Routes, useLocation } from "react-router";
import { SiteLayout } from "./components/SiteLayout";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";

const ArmoryPage = lazy(() => import("./pages/ArmoryPage"));

// La calculadora arrastra el optimizador y el Worker: se carga solo al visitar su ruta.
const CalculatorPage = lazy(() => import("./pages/CalculatorPage"));

/** Al cambiar de ruta, el foco pasa al contenido para que teclado y lectores de pantalla sigan la navegación. */
function useRouteFocus(): void {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById("contenido")?.focus();
  }, [pathname]);
}

export function App() {
  useRouteFocus();
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/calculadora" element={<CalculatorPage />} />
        <Route path="/armory" element={<ArmoryPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
