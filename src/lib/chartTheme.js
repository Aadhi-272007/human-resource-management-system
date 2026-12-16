export const CHART_COLORS = ["#245B4A", "#C5E86C", "#2F7950", "#C28C35", "#78827A", "#B94B3C"];

export const AXIS_PROPS = {
  tick: { fill: "#78827A", fontSize: 11 },
  axisLine: { stroke: "#DDE4DC" },
  tickLine: false,
};

export const TOOLTIP_STYLE = {
  contentStyle: {
    borderRadius: 10,
    border: "1px solid #DDE4DC",
    fontSize: 12,
    boxShadow: "0 8px 24px rgba(23,33,27,0.08)",
  },
  labelStyle: { color: "#17211B", fontWeight: 600, fontSize: 11 },
};

export const PERIOD_OPTIONS = [
  { value: "this_month", label: "This month" },
  { value: "last_3_months", label: "Last 3 months" },
  { value: "this_quarter", label: "This quarter" },
  { value: "this_year", label: "This year" },
];