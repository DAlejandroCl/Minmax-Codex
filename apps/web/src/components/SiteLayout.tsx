import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router";
import { LanguageSwitcher } from "./LanguageSwitcher";

const REPO_URL = "https://github.com/DAlejandroCl/Minmax-Codex";

const skipLink =
  "sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-gold focus:px-3 focus:py-2 focus:text-gold-ink";

/** Cabecera, navegación y pie comunes a todas las páginas. */
export function SiteLayout() {
  const { t } = useTranslation();
  const links = [
    { to: "/", label: t("nav.home"), end: true },
    { to: "/calculadora", label: t("nav.calculator"), end: false },
    { to: "/armory", label: t("nav.armory"), end: false },
  ] as const;

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#contenido" className={skipLink}>
        {t("skip.main")}
      </a>
      <header className="site-header">
        <div className="page flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
          <Link to="/" aria-label={t("nav.brand")} className="brand no-underline">
            <span aria-hidden="true" className="brand-mark">
              M
            </span>
            <span className="font-display text-xl font-bold text-gold">Minmax Codex</span>
          </Link>
          <nav aria-label={t("nav.label")} className="flex gap-1">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className="nav-link no-underline">
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <LanguageSwitcher />
          </div>
        </div>
      </header>
      <div className="flex-1">
        <Suspense
          fallback={
            <p role="status" className="page py-6 text-muted">
              {t("loading")}
            </p>
          }
        >
          <Outlet />
        </Suspense>
      </div>
      <footer className="site-footer">
        <div className="page flex flex-col gap-2 py-6 text-sm text-muted">
          <p>{t("footer.disclaimer")}</p>
          <p>
            <a href={REPO_URL} rel="noreferrer noopener">
              {t("footer.code")}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
