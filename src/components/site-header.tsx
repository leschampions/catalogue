import { Link } from "@tanstack/react-router";

import logo from "@/assets/school-logo.png.asset.json";

export function SiteHeader() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <img
            src={"public/favicon.png"}
            alt="Groupe Scolaire Elazhari Les Champions logo"
            width={36}
            height={36}
            className="size-9 shrink-0"
          />
          <span className="text-sm font-semibold leading-tight tracking-tight sm:text-base">
            Groupe Scolaire Elazhari Les Champions
          </span>
        </Link>
        <nav className="flex shrink-0 items-center gap-6 text-sm">
          <Link
            to="/"
            activeOptions={{ exact: true, includeSearch: false }}
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Browse
          </Link>
          <Link
            to="/staff"
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Staff
          </Link>
        </nav>
      </div>
    </header>
  );
}
