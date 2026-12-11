import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** A salesman's own Zoom connection. The app only ever sees these three facts, never the Zoom keys. */
export interface MyZoomConnection { connected: boolean; zoom_email: string | null; connected_at: string | null }

const db = supabase as any;
export const MY_ZOOM_KEY = ["my-zoom-connection"];

export function useMyZoomConnection(userId?: string | null) {
  return useQuery({
    queryKey: [...MY_ZOOM_KEY, userId],
    enabled: !!userId,
    queryFn: async (): Promise<MyZoomConnection> => {
      const { data, error } = await db.rpc("my_zoom_connection");
      if (error) throw error;
      return { connected: !!data?.connected, zoom_email: data?.zoom_email ?? null, connected_at: data?.connected_at ?? null };
    },
  });
}

/** Whether the salesman pressed "Skip for now" on the optional Zoom setup step. */
export function useZoomSetupSkipped(userId?: string | null) {
  return useQuery({
    queryKey: ["zoom-setup-skipped", userId],
    enabled: !!userId,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await db.rpc("nl_zoom_setup_skipped");
      if (error) throw error;
      return data === true;
    },
  });
}

export async function skipZoomSetup(): Promise<void> {
  const { error } = await db.rpc("nl_zoom_setup_skip");
  if (error) throw error;
}

export type StartResult = { kind: "redirecting" } | { kind: "not_set_up" } | { kind: "error"; message: string };

/** Asks the backend for the Zoom approval page and sends the browser there. */
export async function startZoomConnect(): Promise<StartResult> {
  const { data, error } = await supabase.functions.invoke("zoom-connect-start", {
    body: { return_to: `${window.location.origin}${window.location.pathname}` },
  });
  if (error) return { kind: "error", message: "Couldn't start the Zoom connection. Try again." };
  if (data?.configured === false) return { kind: "not_set_up" };
  if (!data?.url) return { kind: "error", message: data?.error || "Couldn't start the Zoom connection. Try again." };
  // Zoom refuses to show inside an embedded frame (the editor preview), so open a tab there.
  let framed = false;
  try { framed = window.self !== window.top; } catch { framed = true; }
  if (framed) window.open(data.url, "_blank", "noopener"); else window.location.assign(data.url);
  return { kind: "redirecting" };
}

export async function disconnectZoom(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("zoom-disconnect", { body: {} });
  if (error || data?.error) throw new Error("Couldn't disconnect Zoom. Try again.");
}

/** Plain words for ?zoom=error&reason=... */
export function zoomErrorText(reason: string | null): string {
  switch (reason) {
    case "declined": return "You didn't approve the connection in Zoom. Nothing was changed.";
    case "link_expired": return "That took too long, so the link expired. Press Connect Zoom again.";
    case "not_set_up": return "Zoom connection isn't set up yet — ask an admin.";
    default: return "Zoom couldn't be connected. Your meetings keep using the NewLight company Zoom. Try again.";
  }
}

/** Admin: who has their own Zoom connected (email + date only). Keyed by user id. */
export function useAdminZoomConnections(): Record<string, { zoom_email: string | null; connected_at: string | null }> {
  const { data } = useQuery({
    queryKey: ["admin-zoom-connections"],
    queryFn: async () => {
      const { data, error } = await db.rpc("admin_zoom_connections");
      if (error) throw error;
      const map: Record<string, { zoom_email: string | null; connected_at: string | null }> = {};
      for (const r of (data || []) as any[]) map[r.user_id] = { zoom_email: r.zoom_email ?? null, connected_at: r.connected_at ?? null };
      return map;
    },
  });
  return data || {};
}
