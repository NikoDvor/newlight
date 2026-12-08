import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { Avatar, avatarUrls, uploadAvatar } from "@/lib/employeeAvatars";

/** A salesman's own profile photo (shown on the admin Salesman tracking table). Initials until one is uploaded. */
export function MyPhotoCard() {
  const { user } = useWorkspace();
  const [name, setName] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user?.id) return;
    (supabase as any).from("employee_profiles").select("full_name, avatar_url").eq("user_id", user.id).maybeSingle()
      .then(async ({ data }: any) => {
        if (!data) return;
        setIsStaff(true); setName(data.full_name || "");
        if (data.avatar_url) { const u = await avatarUrls([data.avatar_url]); setUrl(u[data.avatar_url] || null); }
      });
  }, [user?.id]);

  if (!isStaff || !user?.id) return null;

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { const p = await uploadAvatar(user.id, f, true); const u = await avatarUrls([p]); setUrl(u[p] || null); toast({ title: "Photo updated" }); }
    catch (e: any) { toast({ title: "Photo not saved", description: e.message, variant: "destructive" }); }
    finally { setBusy(false); }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex items-center gap-4">
      <Avatar name={name} url={url} size={56} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">Profile photo</p>
        <p className="text-xs text-muted-foreground">Shown to NewLight admins next to your name. JPG, PNG or WebP, up to 5 MB.</p>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <button type="button" disabled={busy} onClick={() => ref.current?.click()}
        className="text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted flex items-center gap-1.5 disabled:opacity-50">
        <Camera className="h-3.5 w-3.5" /> {busy ? "Uploading…" : url ? "Change photo" : "Upload photo"}
      </button>
    </div>
  );
}
