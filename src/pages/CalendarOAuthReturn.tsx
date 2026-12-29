// Google / Microsoft send the person back here after "Connect Calendar" (Dec 28 2026). Hands code + state to
// calendar-oauth { finish } and returns to the page they started from with ?calendar=<result>.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function CalendarOAuthReturn() {
  const [msg, setMsg] = useState("Connecting your calendar…");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    (supabase as any).functions.invoke("calendar-oauth", { body: { action: "finish", code: q.get("code") || "", state: q.get("state") || "" } })
      .then(({ data }: any) => {
        const ret = typeof data?.return_to === "string" && data.return_to.startsWith("/") && !data.return_to.startsWith("//") ? data.return_to : "/";
        window.location.replace(`${ret}${ret.includes("?") ? "&" : "?"}calendar=${encodeURIComponent(data?.result || "failed")}`);
      })
      .catch(() => setMsg("Couldn't finish connecting. Close this page and try again from My calendar."));
  }, []);
  return <div className="flex min-h-screen items-center justify-center bg-[#030608] text-sm text-white/70">{msg}</div>;
}
