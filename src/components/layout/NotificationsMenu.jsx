import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { IconButton } from "@/components/layout/ThemeMenu";
import EmptyState from "@/components/aasu/EmptyState";
import { useAuth } from "@/lib/AuthContext";
import { asList } from "@/lib/format";

export default function NotificationsMenu() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => {
    const result = await db.entities.Notification.list("-created_date", 50);
    setRows(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const email = user?.email || "";
  const unread = rows.filter((row) => !(row.read_by || []).includes(email));

  return (
    <Popover onOpenChange={(open) => open && load()}>
      <PopoverTrigger asChild>
        <IconButton aria-label="Notifications" className="relative">
          <Bell className="h-[17px] w-[17px]" strokeWidth={1.8} />
          {unread.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          )}
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="font-heading text-sm font-semibold">Notifications</p>
          <Link to="/notifications" className="text-[11px] font-semibold text-primary hover:underline">
            View all
          </Link>
        </div>
        <div className="max-h-[320px] overflow-y-auto">
          {unread.length ? (
            <ul className="divide-y divide-border">
              {unread.slice(0, 6).map((row) => (
                <li key={row.id} className="px-4 py-2.5">
                  <p className="text-[12px] font-medium">{row.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{row.message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-3">
              <EmptyState
                compact
                icon={Bell}
                title="No unread notifications"
                description="Leave, attendance, payroll and interview alerts appear here as your team works."
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}