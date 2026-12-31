import { CalendarLinksPanel } from "@/components/calendar/CalendarLinksPanel";
import { TourButton } from "@/components/guide/GuideTour";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { AccountPanel } from "@/components/auth/AccountPanel";
import { MyPhotoCard } from "@/components/employee/MyPhotoCard";
import { ZoomConnectCard } from "@/components/employee/ZoomConnect";

export default function AccountSecurity() {
  const { user, isSessionLoading } = useWorkspace();
  if (isSessionLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  return (
    <div className="min-h-screen px-4 py-10 flex justify-center" style={{ background: "hsl(222,38%,5%)" }}>
      <div className="w-full max-w-md space-y-5">
        <Link to="/dashboard" className="text-xs text-white/50 hover:text-white/80 inline-flex items-center gap-1"><ArrowLeft className="h-3 w-3" />Back</Link>
        <h1 className="text-2xl font-bold text-white">Account</h1>
        {/* Dec 28 2026: everyone (NewLight admins too) can connect their calendar from Account. */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><CalendarLinksPanel /></div>
        <AccountPanel />
      </div>
    </div>
  );
}

import FirmMyProfileCard from "@/components/firm/FirmMyProfileCard";
export function MyProfilePage() {
  return (
    <div className="space-y-5 p-1">
      <h1 className="text-2xl font-bold text-foreground">My Profile</h1>
      <div className="rounded-xl border border-white/10 p-4"><p className="mb-2 text-sm font-semibold text-foreground">App tour</p><p className="mb-3 text-xs text-muted-foreground">Walk through every page of your portal, chapter by chapter.</p><TourButton portal="employee" /></div>
      <MyPhotoCard />
      <FirmMyProfileCard />
      <ZoomConnectCard />
      {/* Dec 28 2026: calendar links here too (same panel as My calendar → Settings). */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><CalendarLinksPanel /></div>
      <AccountPanel />
    </div>
  );
}
