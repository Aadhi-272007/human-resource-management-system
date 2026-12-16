import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function LeaveCalendar({ leaves, holidays, month, onMonthChange }) {
  const [year, monthNumber] = month.split("-").map(Number);

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(year, monthNumber - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const startOffset = (first.getUTCDay() + 6) % 7;
    const list = [];
    for (let i = 0; i < startOffset; i += 1) list.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${year}-${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      list.push({
        day,
        iso,
        leaves: leaves.filter((leave) => leave.start_date <= iso && leave.end_date >= iso),
        holiday: holidays.find((holiday) => holiday.date === iso),
      });
    }
    return list;
  }, [year, monthNumber, leaves, holidays]);

  const shiftMonth = (delta) => {
    const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
    onMonthChange(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-heading text-sm font-semibold">
          {new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </p>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => shiftMonth(-1)} aria-label="Previous month">
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => shiftMonth(1)} aria-label="Next month">
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((day) => (
          <div key={day} className="pb-1 text-center text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
            {day}
          </div>
        ))}
        {cells.map((cell, index) => (
          <div
            key={cell ? cell.iso : `empty-${index}`}
            className={`min-h-[74px] rounded-md border p-1.5 ${
              cell ? "border-border bg-card" : "border-transparent"
            }`}
          >
            {cell && (
              <>
                <div className="flex items-center justify-between">
                  <span className="num text-[11px] font-semibold text-foreground/80">{cell.day}</span>
                  {cell.holiday && <span className="h-1.5 w-1.5 rounded-full bg-warning" />}
                </div>
                {cell.holiday && (
                  <p className="mt-0.5 truncate text-[9.5px] font-medium text-warning" title={cell.holiday.name}>
                    {cell.holiday.name}
                  </p>
                )}
                <div className="mt-1 space-y-0.5">
                  {cell.leaves.slice(0, 2).map((leave) => (
                    <p
                      key={leave.id}
                      className="truncate rounded bg-primary/10 px-1 py-0.5 text-[9.5px] font-medium text-primary"
                      title={`${leave.employee_name} · ${leave.leave_type_name}`}
                    >
                      {leave.employee_name?.split(" ")[0]} · {leave.leave_type_name}
                    </p>
                  ))}
                  {cell.leaves.length > 2 && (
                    <p className="text-[9px] text-muted-foreground">+{cell.leaves.length - 2} more</p>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Showing approved and pending leave. Holidays are marked with a dot. Today is {formatDate(new Date().toISOString())}.
      </p>
    </div>
  );
}