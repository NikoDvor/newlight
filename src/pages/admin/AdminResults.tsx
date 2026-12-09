import { Navigate, useParams } from "react-router-dom";

/** Results was merged into Statistics (Dec 8 2026). Old links land on the matching Statistics tab. */
const MAP: Record<string, string> = {
  summary: "", funnel: "funnel", cold: "cold", meetings: "meetings", losses: "losses", reps: "reps", scorecard: "scorecard",
};

export default function AdminResults() {
  const { tab = "summary" } = useParams<{ tab?: string }>();
  const to = MAP[tab] ?? "";
  return <Navigate to={to ? `/admin/statistics/${to}` : "/admin/statistics"} replace />;
}
