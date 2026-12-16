import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV_GROUPS, isItemActive } from "@/components/layout/nav-config";
import Logo from "@/components/aasu/Logo";
import { cn } from "@/lib/utils";

export default function Sidebar({ collapsed = false, onToggleCollapse, onNavigate }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeGroup =
    NAV_GROUPS.find((group) => group.items.some((item) => isItemActive(pathname, item.to)))?.label ||
    "Overview";
  const [open, setOpen] = useState({ Overview: true });

  useEffect(() => {
    setOpen((prev) => (prev[activeGroup] ? prev : { ...prev, [activeGroup]: true }));
  }, [activeGroup]);

  const toggle = (label) => setOpen((prev) => ({ ...prev, [label]: !prev[label] }));

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div
        className={cn(
          "flex h-[68px] shrink-0 items-center border-b border-sidebar-border",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <Link to="/" onClick={onNavigate} aria-label="AASU dashboard">
          <Logo compact={collapsed} markSize={collapsed ? 30 : 32} />
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse navigation"
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="aasu-scroll min-h-0 flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        {NAV_GROUPS.map((group, gi) => {
          const isOpen = collapsed ? true : !!open[group.label];
          return (
            <div key={group.label} className={cn(gi > 0 && "mt-1")}>
              {collapsed ? (
                gi > 0 && <div className="mx-3 my-2 border-t border-sidebar-border" />
              ) : (
                <button
                  type="button"
                  onClick={() => toggle(group.label)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left"
                >
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    {group.label}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                      isOpen ? "rotate-0" : "-rotate-90",
                    )}
                  />
                </button>
              )}

              <div
                className={cn(
                  "grid overflow-hidden transition-all duration-200",
                  isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <ul className="min-h-0 space-y-0.5 pt-0.5">
                  {group.items.map((item) => {
                    const active = isItemActive(pathname, item.to);
                    const Icon = item.icon;
                    return (
                      <li key={item.to}>
                        <Link
                          to={item.to}
                          onClick={onNavigate}
                          title={collapsed ? item.label : undefined}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "group relative flex items-center gap-2.5 rounded-md py-2 text-[12.5px] font-medium transition-colors",
                            collapsed ? "justify-center px-2" : "px-2.5",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "text-foreground/80 hover:bg-secondary hover:text-foreground",
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active ? "text-accent" : "text-muted-foreground group-hover:text-foreground",
                            )}
                            strokeWidth={1.9}
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                          {active && !collapsed && (
                            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-sidebar-border px-3 py-3">
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand navigation"
            className="flex w-full justify-center rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        ) : (
          <div className="rounded-lg bg-secondary/70 px-3 py-2.5">
            <p className="font-heading text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
              People. Performance. Precision.
            </p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              AASU HRMS · India
            </p>
          </div>
        )}
      </div>
    </div>
  );
}