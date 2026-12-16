import {
  LayoutDashboard,
  Users,
  Network,
  Building2,
  BadgeCheck,
  CalendarCheck,
  CalendarDays,
  Clock,
  CalendarRange,
  Wallet,
  Layers,
  FileText,
  UserSearch,
  Briefcase,
  UsersRound,
  ScanSearch,
  GitCompare,
  CalendarClock,
  Target,
  Goal,
  ClipboardCheck,
  FolderLock,
  BarChart3,
  Sparkles,
  Bell,
  ScrollText,
  Settings,
} from "lucide-react";

export const NAV_GROUPS = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", to: "/", icon: LayoutDashboard }],
  },
  {
    label: "People",
    items: [
      { label: "Employee Directory", to: "/employees", icon: Users },
      { label: "Organization", to: "/organization", icon: Network },
      { label: "Departments", to: "/departments", icon: Building2 },
      { label: "Designations", to: "/designations", icon: BadgeCheck },
    ],
  },
  {
    label: "Workforce",
    items: [
      { label: "Attendance", to: "/attendance", icon: CalendarCheck },
      { label: "Leave Management", to: "/leave", icon: CalendarDays },
      { label: "Shifts", to: "/shifts", icon: Clock },
      { label: "Holidays", to: "/holidays", icon: CalendarRange },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Payroll", to: "/payroll", icon: Wallet },
      { label: "Salary Structures", to: "/salary-structures", icon: Layers },
      { label: "Payslips", to: "/payslips", icon: FileText },
    ],
  },
  {
    label: "Talent",
    items: [
      { label: "Recruitment", to: "/recruitment", icon: Briefcase },
      { label: "Job Openings", to: "/job-openings", icon: Briefcase },
      { label: "Candidates", to: "/candidates", icon: UsersRound },
      { label: "Resume Analyzer", to: "/resume-analyzer", icon: ScanSearch },
      { label: "Candidate Comparison", to: "/candidate-comparison", icon: GitCompare },
      { label: "Interviews", to: "/interviews", icon: CalendarClock },
    ],
  },
  {
    label: "More",
    collapsedByDefault: true,
    items: [
      { label: "Performance", to: "/performance", icon: Target },
      { label: "Employee Goals", to: "/goals", icon: Goal },
      { label: "Performance Reviews", to: "/reviews", icon: ClipboardCheck },
      { label: "Documents", to: "/documents", icon: FolderLock },
      { label: "Analytics", to: "/analytics", icon: BarChart3 },
      { label: "AASU AI Assistant", to: "/ai-assistant", icon: Sparkles },
      { label: "Notifications", to: "/notifications", icon: Bell },
      { label: "Audit Logs", to: "/audit-logs", icon: ScrollText },
      { label: "Settings", to: "/settings", icon: Settings },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

export function isItemActive(pathname, to) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

const DETAIL_LABELS = {
  employees: "Employee Profile",
  candidates: "Candidate Profile",
  "job-openings": "Job Opening",
};

export function crumbsFor(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const direct = ALL_NAV_ITEMS.find((item) => item.to === clean);
  if (direct) return [{ label: direct.group }, { label: direct.label }];
  const segments = clean.split("/").filter(Boolean);
  const parent = ALL_NAV_ITEMS.find((item) => item.to === `/${segments[0]}`);
  if (parent && segments.length > 1) {
    return [
      { label: parent.group },
      { label: parent.label, to: parent.to },
      { label: DETAIL_LABELS[segments[0]] || "Details" },
    ];
  }
  return [{ label: "AASU" }, { label: "Dashboard" }];
}