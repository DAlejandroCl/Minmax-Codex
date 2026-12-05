import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { HeroTalents } from "../components/HeroTalents";
import { useSeo } from "../seo/useSeo";

const NEXT = [
  { key: "builds", status: "building" },
  { key: "bis", status: "planned" },
  { key: "character", status: "planned" },
  { key: "wiki", status: "planned" },
  { key: "leveling", status: "planned" },
] as const;

export function HomePage() {
  const { t } = useTranslation();
  useSeo({ title: t("home.pageTitle"), description: t("seo.home") });
  return (
    <main id="contenido" tabIndex={-1} className="page flex flex-col gap-16 py-10 outline-none">
      <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col gap-5">
          <h1 className="max-w-[18ch] text-4xl leading-[1.1] font-bold sm:text-5xl">
            {t("home.headline")}
          </h1>
          <p className="max-w-[48ch] text-lg text-muted">{t("home.tagline")}</p>
          <nav aria-label={t("home.navLabel")} className="flex flex-wrap gap-3 pt-2">
            <Link to="/calculadora" className="btn btn-primary inline-block no-underline">
              {t("home.openCalculator")}
            </Link>
            <Link to="/armory" className="btn inline-block no-underline">
              {t("home.openArmory")}
            </Link>
          </nav>
        </div>
        <HeroTalents />
      </section>

      <section aria-labelledby="home-now" className="flex flex-col gap-6">
        <h2 id="home-now" className="text-2xl font-bold">
          {t("home.now.heading")}
        </h2>
        <div className="grid gap-8 md:grid-cols-2">
          {(
            [
              ["calculator", "/calculadora"],
              ["armory", "/armory"],
            ] as const
          ).map(([key, to]) => (
            <article key={key} className="flex flex-col gap-2 border-t border-line-strong pt-4">
              <h3 className="text-xl font-bold text-gold">{t(`home.now.${key}.title`)}</h3>
              <p className="max-w-[56ch]">{t(`home.now.${key}.body`)}</p>
              <Link to={to} className="self-start font-semibold">
                {t(`home.now.${key}.link`)}
              </Link>
            </article>
          ))}
        </div>
        <p role="note" className="text-sm text-muted">
          {t("home.now.notice")}
        </p>
      </section>

      <section aria-labelledby="home-next" className="flex flex-col gap-4">
        <h2 id="home-next" className="text-2xl font-bold">
          {t("home.next.heading")}
        </h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {NEXT.map(({ key, status }) => (
            <li
              key={key}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line py-3 first:border-t-0"
            >
              <div className="min-w-0">
                <p className="font-semibold">{t(`home.next.${key}.name`)}</p>
                <p className="max-w-[60ch] text-sm text-muted">{t(`home.next.${key}.body`)}</p>
              </div>
              <span className="status-pill" data-status={status}>
                {t(`home.next.${status}`)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="home-about"
        className="flex flex-col gap-2 border-t border-line-strong pt-4"
      >
        <h2 id="home-about" className="text-xl font-bold">
          {t("home.about.heading")}
        </h2>
        <p className="max-w-[60ch] text-muted">{t("home.about.body")}</p>
      </section>
    </main>
  );
}
