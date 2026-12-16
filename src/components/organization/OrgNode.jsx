import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";

export default function OrgNode({ node, childrenMap, deptName, desigName }) {
  const [open, setOpen] = useState(true);
  const children = childrenMap[node.id] || [];

  return (
    <li>
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={!children.length}
          aria-label={open ? "Collapse reports" : "Expand reports"}
          className={cn(
            "mt-3 rounded p-0.5 text-muted-foreground",
            children.length ? "hover:bg-secondary hover:text-foreground" : "opacity-0",
          )}
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>

        <div className="min-w-0 rounded-lg border border-border bg-card px-3 py-2 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[10.5px] font-bold text-primary">
              {initials(`${node.first_name} ${node.last_name}`)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-semibold leading-tight text-foreground">
                {node.first_name} {node.last_name}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {desigName(node.designation) || "—"} · {deptName(node.department) || "—"}
              </p>
            </div>
          </div>
          {children.length > 0 && (
            <p className="num mt-1.5 text-[10px] text-muted-foreground">{children.length} direct report{children.length > 1 ? "s" : ""}</p>
          )}
        </div>
      </div>

      {open && children.length > 0 && (
        <ul className="ml-4 mt-1.5 space-y-1.5 border-l border-border pl-4">
          {children.map((child) => (
            <OrgNode
              key={child.id}
              node={child}
              childrenMap={childrenMap}
              deptName={deptName}
              desigName={desigName}
            />
          ))}
        </ul>
      )}
    </li>
  );
}