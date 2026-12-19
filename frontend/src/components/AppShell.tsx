import { NavLink, Outlet, useLocation } from "react-router-dom";
import Play from "@/pages/Play";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/", label: "Play", testid: "nav-link-play" },
  { to: "/vocabulary", label: "Topics", testid: "nav-link-vocabulary" },
  { to: "/stats", label: "Stats", testid: "nav-link-stats" },
  { to: "/how-to-play", label: "Rules", testid: "nav-link-rules" },
];

const OTHER_PAGES = new Set(LINKS.map((l) => l.to).filter((to) => to !== "/"));

export default function AppShell() {
  // The game board stays mounted on every page so an unfinished game survives navigation.
  const onPlay = !OTHER_PAGES.has(useLocation().pathname);
  return (
    <div className="min-h-screen felt text-foreground">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-felt-deep/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3 md:px-6">
          <NavLink to="/" className="flex items-baseline gap-2" data-testid="app-logo">
            <span className="font-serif text-xl font-semibold tracking-tight text-paper md:text-2xl">
              NCLEX
            </span>
            <span className="font-serif text-xl italic text-ochre md:text-2xl">Solitaire</span>
          </NavLink>
          <nav className="flex items-center gap-1">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                data-testid={l.testid}
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-200",
                    isActive ? "bg-ochre text-[#2B1900]" : "text-emerald-100/80 hover:bg-white/5 hover:text-white",
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <Play active={onPlay} />
        {!onPlay && <Outlet />}
      </main>
      <Toaster richColors />
    </div>
  );
}
