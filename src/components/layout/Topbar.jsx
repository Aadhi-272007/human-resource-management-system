import { Link, useRouterState } from "@tanstack/react-router";
import {
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCog,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { crumbsFor } from "@/components/layout/nav-config";
import NotificationsMenu from "@/components/layout/NotificationsMenu";
import ThemeMenu, { IconButton } from "@/components/layout/ThemeMenu";
import { useAuth } from "@/lib/AuthContext";
import { initials } from "@/lib/format";

const SHORTCUTS = [
  ["⌘ / Ctrl + K", "Command palette"],
  ["G then D", "Go to dashboard"],
  ["G then E", "Go to employee directory"],
  ["?", "Open this help panel"],
];

export default function Topbar({ onOpenMobile, onOpenPalette }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const crumbs = crumbsFor(pathname);
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation"
          className="rounded-lg border border-border bg-card p-2 text-foreground lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="hidden min-w-0 items-center gap-2 md:flex">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            Workspace
          </span>
          <span className="rounded-md bg-primary/8 px-2 py-1 text-[11px] font-semibold text-primary">
            AASU · India
          </span>
        </div>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs xl:flex">
          {crumbs.map((crumb, i) => (
            <span key={`${crumb.label}-${i}`} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground/60" />}
              {crumb.to ? (
                <Link to={crumb.to} className="text-muted-foreground hover:text-foreground">
                  {crumb.label}
                </Link>
              ) : (
                <span className={i === crumbs.length - 1 ? "font-semibold text-foreground" : "text-muted-foreground"}>
                  {crumb.label}
                </span>
              )}
            </span>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPalette}
            className="hidden h-9 w-[240px] items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-[12.5px] text-muted-foreground transition-colors hover:border-primary/30 lg:flex xl:w-[300px]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="truncate">Search people, jobs, documents…</span>
            <kbd className="ml-auto rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>
          <IconButton aria-label="Search" onClick={onOpenPalette} className="lg:hidden">
            <Search className="h-[17px] w-[17px]" strokeWidth={1.8} />
          </IconButton>

          <Popover>
            <PopoverTrigger asChild>
              <IconButton aria-label="Help" className="hidden sm:inline-flex">
                <HelpCircle className="h-[17px] w-[17px]" strokeWidth={1.8} />
              </IconButton>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[300px]">
              <p className="font-heading text-sm font-semibold">Keyboard shortcuts</p>
              <ul className="mt-3 space-y-2">
                {SHORTCUTS.map(([keys, label]) => (
                  <li key={keys} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-muted-foreground">{label}</span>
                    <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                      {keys}
                    </kbd>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
                AASU · People. Performance. Precision.
              </p>
            </PopoverContent>
          </Popover>

          <ThemeMenu
            trigger={
              <IconButton aria-label="Theme" className="hidden sm:inline-flex">
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" strokeLinecap="round" />
                </svg>
              </IconButton>
            }
          />

          <NotificationsMenu />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg border border-border bg-card py-1 pl-1 pr-2.5 transition-colors hover:border-primary/30"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
                  {initials(user?.full_name || user?.email)}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[130px] truncate text-[12px] font-semibold leading-tight">
                    {user?.full_name || "AASU User"}
                  </span>
                  <span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    {user?.role || "member"}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <span className="block truncate text-sm font-semibold">{user?.full_name || "AASU User"}</span>
                <span className="block truncate text-[11px] font-normal text-muted-foreground">
                  {user?.email || "—"}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <UserCog className="mr-2 h-4 w-4" />
                  Profile & preferences
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Settings className="mr-2 h-4 w-4" />
                  Workspace settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => logout()}>
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}