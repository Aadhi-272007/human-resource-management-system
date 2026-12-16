import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { NAV_GROUPS } from "@/components/layout/nav-config";

const ACTIONS = [
  { label: "Add employee", to: "/employees", search: { new: "1" } },
  { label: "Create department", to: "/departments", search: { new: "1" } },
  { label: "Create job opening", to: "/job-openings", search: { new: "1" } },
  { label: "Upload resume for analysis", to: "/resume-analyzer" },
  { label: "Run monthly payroll", to: "/payroll" },
  { label: "Apply for leave", to: "/leave", search: { tab: "requests" } },
  { label: "Mark attendance", to: "/attendance" },
];

export default function CommandPalette({ open, onOpenChange }) {
  const navigate = useNavigate();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const go = (to, search) => {
    onOpenChange(false);
    navigate({ to, search: search || {} });
  };

  if (!mounted) return null;

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search pages, modules and actions…" />
      <CommandList>
        <CommandEmpty>No matching page or action.</CommandEmpty>
        {NAV_GROUPS.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.to}
                  value={`${item.label} ${group.label}`}
                  onSelect={() => go(item.to)}
                >
                  <Icon className="mr-2 h-4 w-4 text-muted-foreground" />
                  {item.label}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading="Quick actions">
          {ACTIONS.map((action) => (
            <CommandItem
              key={action.label}
              value={action.label}
              onSelect={() => go(action.to, action.search)}
            >
              {action.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}