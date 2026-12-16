import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import DashboardView from "@/components/dashboard/DashboardView";
import useDashboardData from "@/hooks/useDashboardData";

export const Route = createFileRoute("/_authed/")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Workforce Overview · AASU" }],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const [period, setPeriod] = useState("this_month");
  const { data, loading } = useDashboardData(period);

  return (
    <DashboardView data={data} period={period} onPeriodChange={setPeriod} loading={loading} />
  );
}