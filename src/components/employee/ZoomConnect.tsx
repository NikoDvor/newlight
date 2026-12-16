import { getAccountScope } from "@/lib/accountScope";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import {
  MY_ZOOM_KEY, disconnectZoom, skipZoomSetup, startZoomConnect, useMyZoomConnection, useZoomSetupSkipped, zoomErrorText,
} from "@/lib/zoomConnection";

const NOT_SET_UP = "Zoom connection isn't set up yet — ask an admin.";
/** Shows the result of coming back from Zoom (?zoom=connected / ?zoom=error&reason=…) once, then cleans the address. */
function useZoomReturnToast() {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const result = params.get("zoom");
  const reason = params.get("reason");
  useEffect(() => {
    if (!result) return;
    if (result === "connected") toast.success("Zoom connected. Your new meetings will be hosted on your own Zoom.");
    else toast.error(zoomErrorText(reason));
    qc.invalidateQueries({ queryKey: MY_ZOOM_KEY });
    const next = new URLSearchParams(params);
    next.delete("zoom"); next.delete("reason");
    setParams(next, { replace: true });
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps
}

function useConnect() {
  const [busy, setBusy] = useState(false);
  const [notSetUp, setNotSetUp] = useState(false);
  const connect = async () => {
    setBusy(true);
    const r = await startZoomConnect();
    if (r.kind === "not_set_up") setNotSetUp(true);
    if (r.kind === "error") toast.error(r.message);
    // When redirecting in this tab the page is about to leave; in a new tab, let them press again.
    setBusy(false);
  };
  return { busy, notSetUp, connect };
}

/** Profile → Zoom. Connect your own Zoom so meetings are hosted there; otherwise the company Zoom is used. */
/** Firm accounts don't host on Zoom (NewLight's company Zoom is NewLight's only): no Zoom setup there. */
export function ZoomConnectCard() { return getAccountScope() ? null : <ZoomConnectCardInner />; }
function ZoomConnectCardInner() {
  const { user } = useWorkspace();
  const qc = useQueryClient();
  const { data, isLoading, isError } = useMyZoomConnection(user?.id);
  const { busy, notSetUp, connect } = useConnect();
  const [leaving, setLeaving] = useState(false);
  useZoomReturnToast();

  if (!user?.id) return null;

  const disconnect = async () => {
    setLeaving(true);
    try {
      await disconnectZoom();
      toast.success("Zoom disconnected. New meetings use the NewLight company Zoom.");
      qc.invalidateQueries({ queryKey: MY_ZOOM_KEY });
    } catch (e: any) { toast.error(e.message); }
    finally { setLeaving(false); }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center gap-4">
      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Video className="h-6 w-6" /></div>
      <div className="flex-1 min-w-[200px]">
        <p className="text-sm font-semibold text-foreground">Zoom</p>
        {isLoading ? <p className="text-xs text-muted-foreground">Checking…</p>
          : isError ? <p className="text-xs text-muted-foreground">Couldn't check your Zoom connection. Reload to try again.</p>
          : data?.connected ? (
            <p className="text-xs text-muted-foreground">
              <span className="text-foreground">Connected as {data.zoom_email || "your Zoom account"}</span>. Your meetings are hosted on your own Zoom.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Your meetings will be hosted on your own Zoom. Without it they use the NewLight company Zoom.</p>
          )}
        {notSetUp && !data?.connected && <p className="mt-1 text-xs text-amber-500" role="status">{NOT_SET_UP}</p>}
      </div>
      {!isLoading && !isError && (data?.connected ? (
        <Button type="button" size="sm" variant="outline" disabled={leaving} onClick={disconnect}>
          {leaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Disconnect
        </Button>
      ) : !notSetUp && (
        <Button type="button" size="sm" disabled={busy} onClick={connect}>
          {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Connect Zoom
        </Button>
      ))}
    </div>
  );
}

/**
 * Account setup, optional step: "Connect your Zoom" with Connect and Skip for now.
 * Shown on the salesman's home until they connect or skip. It never blocks dialing or selling.
 */
export function ZoomSetupStep() { return getAccountScope() ? null : <ZoomSetupStepInner />; }
function ZoomSetupStepInner() {
  const { user } = useWorkspace();
  const qc = useQueryClient();
  const conn = useMyZoomConnection(user?.id);
  const skipped = useZoomSetupSkipped(user?.id);
  const { busy, notSetUp, connect } = useConnect();
  const [hiding, setHiding] = useState(false);
  useZoomReturnToast();

  // Say nothing until both answers are in, and nothing at all if either can't be read.
  if (!user?.id || !conn.data || skipped.data === undefined) return null;
  if (conn.data.connected || skipped.data) return null;

  const skip = async () => {
    setHiding(true);
    try { await skipZoomSetup(); qc.setQueryData(["zoom-setup-skipped", user.id], true); }
    catch { toast.error("Couldn't save that. Try again."); }
    finally { setHiding(false); }
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 flex flex-wrap items-center gap-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/20 text-primary"><Video className="h-5 w-5" /></div>
      <div className="flex-1 min-w-[220px]">
        <p className="text-sm font-semibold text-foreground">Connect your Zoom <span className="font-normal text-muted-foreground">· optional setup step</span></p>
        <p className="text-xs text-muted-foreground">Your meetings will be hosted on your own Zoom. Without it they use the NewLight company Zoom. You can do this later in My Profile.</p>
        {notSetUp && <p className="mt-1 text-xs text-amber-500" role="status">{NOT_SET_UP}</p>}
      </div>
      {!notSetUp && (
        <Button type="button" size="sm" disabled={busy} onClick={connect}>
          {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Connect Zoom
        </Button>
      )}
      <Button type="button" size="sm" variant="outline" disabled={hiding} onClick={skip}>Skip for now</Button>
    </div>
  );
}
