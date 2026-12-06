import { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { primeEmployeeClientId } from "@/hooks/useEmployeeClientId";
import { startSession, endSession, installSessionLifecycleHandlers } from "@/lib/sessionTracking";

type ViewMode = "admin" | "workspace" | "employee";

interface EmployeeProfile {
  full_name: string;
  email: string;
  department: string | null;
  job_title: string | null;
  employee_role: string;
  client_id?: string | null;
}
export interface UserRoleRow { role: string; client_id: string | null }

interface ClientBranding {
  logo_url: string;
  primary_color: string;
  secondary_color: string;
  company_name: string;
  welcome_message: string;
  app_icon_url: string;
  pwa_icon_url: string;
  splash_logo_url: string;
  app_display_name: string;
  updated_at: string | null;
}

const defaultBranding: ClientBranding = {
  logo_url: "",
  primary_color: "#3B82F6",
  secondary_color: "#06B6D4",
  company_name: "",
  welcome_message: "Welcome to your business dashboard",
  app_icon_url: "",
  pwa_icon_url: "",
  splash_logo_url: "",
  app_display_name: "",
  updated_at: null,
};

interface WorkspaceContextType {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  activeClientId: string | null;
  setActiveClientId: (id: string | null) => void;
  activeClientName: string | null;
  isAdmin: boolean;
  user: any;
  branding: ClientBranding;
  userRole: string | null;
  employeeProfile: EmployeeProfile | null;
  roles: UserRoleRow[];
  rolesLoaded: boolean;
  isSessionLoading: boolean;
  sessionExpired: boolean;
  signOut: () => Promise<void>;
}

export const WorkspaceContext = createContext<WorkspaceContextType>({
  viewMode: "workspace",
  setViewMode: () => {},
  activeClientId: null,
  setActiveClientId: () => {},
  activeClientName: null,
  isAdmin: false,
  user: null,
  branding: defaultBranding,
  userRole: null,
  employeeProfile: null,
  roles: [],
  rolesLoaded: false,
  isSessionLoading: true,
  sessionExpired: false,
  signOut: async () => {},
});

/* Last known roles + employee profile for this device, so a returning user's app opens without waiting. */
interface RoleCache { roles: UserRoleRow[]; profile: EmployeeProfile | null }
const ROLE_CACHE_KEY = "nl_role_cache_v1";
function readRoleCache(userId: string): RoleCache | null {
  try {
    const c = JSON.parse(localStorage.getItem(ROLE_CACHE_KEY) || "null");
    return c && c.userId === userId && Array.isArray(c.roles) && c.roles.length ? { roles: c.roles, profile: c.profile ?? null } : null;
  } catch { return null; }
}
function writeRoleCache(userId: string, roles: UserRoleRow[], profile: EmployeeProfile | null) {
  try { localStorage.setItem(ROLE_CACHE_KEY, JSON.stringify({ userId, roles, profile })); } catch { /* storage full/blocked */ }
}
function clearRoleCache() { try { localStorage.removeItem(ROLE_CACHE_KEY); } catch { /* ignore */ } }

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [viewMode, setViewMode] = useState<ViewMode>("admin");
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  const [activeClientName, setActiveClientName] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [branding, setBranding] = useState<ClientBranding>(defaultBranding);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [employeeProfile, setEmployeeProfile] = useState<EmployeeProfile | null>(null);
  const [isSessionLoading, setIsSessionLoading] = useState(true);
  const [roles, setRoles] = useState<UserRoleRow[]>([]);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const rolesRef = useRef<UserRoleRow[]>([]);
  const [sessionExpired, setSessionExpired] = useState(false);

  const signOut = async () => {
    clearRoleCache();
    await endSession();
    await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
    setUserRole(null);
    setEmployeeProfile(null);
    setActiveClientId(null);
    setSessionExpired(false);
    roleLoadRef.current = null;
    rolesRef.current = [];
    setRoles([]);
    setRolesLoaded(false);
  };

  // Detect auth/JWT failures (stale tokens — common in installed PWAs)
  const isAuthError = (err: any): boolean => {
    if (!err) return false;
    const status = (err as any).status ?? (err as any).statusCode;
    if (status === 401 || status === 403) return true;
    const blob = `${err.code ?? ""} ${err.message ?? ""}`.toLowerCase();
    return (
      blob.includes("bad_jwt") ||
      blob.includes("invalid claim") ||
      blob.includes("missing sub claim") ||
      blob.includes("jwt expired") ||
      blob.includes("invalid jwt") ||
      blob.includes("pgrst301")
    );
  };

  // Fetch user role from user_roles table — supports multi-workspace users
  // `attempt` guards against infinite retry loops: one refresh + retry max.
  const fetchUserRole = async (userId: string, attempt = 0, netAttempt = 0): Promise<void> => {
    // Speed (Dec 6): ask for the employee profile at the same time as the roles instead of after them.
    // For admins and client users it simply comes back empty and is ignored.
    const profileP = supabase
      .from("employee_profiles")
      .select("full_name, email, department, job_title, employee_role, client_id")
      .eq("user_id", userId)
      .maybeSingle()
      .then((r) => r); // .then() sends it now (query builders only run when awaited)
    // Fetch ALL roles for this user (multi-workspace support)
    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role, client_id")
      .eq("user_id", userId);

    if (rolesError) {
      if (isAuthError(rolesError) && attempt === 0) {
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError && refreshed?.session?.user) {
          (window as any).__nl_token__ = refreshed.session.access_token;
          return fetchUserRole(refreshed.session.user.id, 1);
        }
        setSessionExpired(true);
        return;
      }
      if (isAuthError(rolesError)) {
        setSessionExpired(true);
        return;
      }
      // Non-auth failure (network/RLS). Right after a service-worker update
      // reload the network can briefly fail; retry with backoff instead of
      // leaving the user role-less (which rendered the logged-out landing page).
      console.error("[WorkspaceContext] user_roles query failed:", rolesError);
      if (netAttempt < 3) {
        await new Promise(r => setTimeout(r, 400 * Math.pow(2, netAttempt)));
        return fetchUserRole(userId, attempt, netAttempt + 1);
      }
      return;
    }

    setSessionExpired(false);
    rolesRef.current = (roles ?? []) as UserRoleRow[];
    setRoles(rolesRef.current);
    setRolesLoaded(true);

    if (roles && roles.length > 0) {
      const adminRoles = ["admin", "operator"];
      const employeeRoles = ["marketing_staff", "support_staff"];
      const hasAdmin = roles.some(r => adminRoles.includes(r.role));
      const employeeRole = roles.find(r => employeeRoles.includes(r.role));

      if (hasAdmin) {
        const adminRole = roles.find(r => adminRoles.includes(r.role));
        setUserRole(adminRole?.role || "admin");
        setIsAdmin(true);
        writeRoleCache(userId, rolesRef.current, null);
      } else if (employeeRole) {
        setUserRole(employeeRole.role);
        setIsAdmin(false);
        setViewMode("employee");
        setActiveClientId(null);
        const { data: profile, error: profileError } = await profileP;
        if (profileError) {
          if (isAuthError(profileError) && attempt === 0) {
            const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
            if (!refreshError && refreshed?.session?.user) {
              (window as any).__nl_token__ = refreshed.session.access_token;
              return fetchUserRole(refreshed.session.user.id, 1);
            }
            setSessionExpired(true);
            return;
          }
          if (isAuthError(profileError)) {
            setSessionExpired(true);
            return;
          }
          console.error("[WorkspaceContext] employee_profiles query failed:", profileError);
          return;
        }
        primeEmployeeClientId(userId, (profile as any)?.client_id);
        setEmployeeProfile(profile ?? null);
        writeRoleCache(userId, rolesRef.current, profile ?? null);
      } else {
        // Client user — prefer a role row that carries an explicit client_id
        // (e.g. the client_owner row from provisioning) over the default
        // client_team row inserted by the signup trigger, which has null
        // client_id and would leave the workspace unresolved.
        const withClient = roles.find(r => !!r.client_id) || roles[0];
        setUserRole(withClient.role);
        setIsAdmin(false);
        // Only auto-set client if none is already set (e.g. from /w/:slug)
        if (!activeClientId && withClient.client_id) {
          setActiveClientId(withClient.client_id);
          setViewMode("workspace");
        }
        writeRoleCache(userId, rolesRef.current, null);
      }
    } else {
      // Genuinely empty result (no error) — real "no workspace assigned" case.
      setUserRole("client_team");
      setIsAdmin(false);
    }
  };


  const initialCheckDone = useRef(false);
  // Single shared role lookup per user: getSession() and onAuthStateChange
  // (INITIAL_SESSION / SIGNED_IN / TOKEN_REFRESHED) all reuse this promise.
  const roleLoadRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const loadRolesOnce = (userId: string) => {
    if (roleLoadRef.current?.userId === userId) return roleLoadRef.current.promise;
    const promise = fetchUserRole(userId);
    roleLoadRef.current = { userId, promise };
    return promise;
  };

  const applyCachedRoles = (userId: string, c: RoleCache) => {
    rolesRef.current = c.roles;
    setRoles(c.roles);
    setRolesLoaded(true);
    const adminRoles = ["admin", "operator"];
    const employeeRoles = ["marketing_staff", "support_staff"];
    const adminRole = c.roles.find(r => adminRoles.includes(r.role));
    const employeeRole = c.roles.find(r => employeeRoles.includes(r.role));
    if (adminRole) { setUserRole(adminRole.role); setIsAdmin(true); }
    else if (employeeRole) {
      setUserRole(employeeRole.role); setIsAdmin(false); setViewMode("employee"); setActiveClientId(null);
      primeEmployeeClientId(userId, c.profile?.client_id);
      setEmployeeProfile(c.profile);
    } else if (c.roles.length) {
      const withClient = c.roles.find(r => !!r.client_id) || c.roles[0];
      setUserRole(withClient.role); setIsAdmin(false);
      if (withClient.client_id) { setActiveClientId(withClient.client_id); setViewMode("workspace"); }
    }
  };

  useEffect(() => {
    installSessionLifecycleHandlers();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user ?? null;
      setUser((prev: any) => (prev?.id === u?.id && prev?.email_confirmed_at === u?.email_confirmed_at ? prev : u));
      (window as any).__nl_token__ = session?.access_token;
      if (u) {
        const p = loadRolesOnce(u.id);
        if (event === "SIGNED_IN") {
          // Reuse the shared role lookup instead of re-querying user_roles.
          p.then(() => startSession(u.id, rolesRef.current.find(r => r.client_id)?.client_id ?? rolesRef.current[0]?.client_id ?? null));
        }
        p.finally(() => setIsSessionLoading(false));
      } else {
        roleLoadRef.current = null;
        rolesRef.current = [];
        setRoles([]);
        // Guard against the race where onAuthStateChange fires with a
        // momentarily-null session before getSession() has restored from
        // storage. Only close the loading gate on a no-user signal once the
        // authoritative initial getSession() check has completed.
        if (initialCheckDone.current) {
          setIsAdmin(false);
          setUserRole(null);
          setEmployeeProfile(null);
          setIsSessionLoading(false);
        }
      }
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      const u = session?.user ?? null;
      setUser((prev: any) => (prev?.id === u?.id && prev?.email_confirmed_at === u?.email_confirmed_at ? prev : u));
      (window as any).__nl_token__ = session?.access_token;
      if (u) {
        // Speed (Dec 6): open the app right away with the roles saved from the last visit on this
        // device; the fresh lookup below runs in the background and corrects anything that changed.
        // (Only decides which screens to show — the database checks every request on its own.)
        const cached = readRoleCache(u.id);
        if (cached) {
          applyCachedRoles(u.id, cached);
          setIsSessionLoading(false);
        }
        loadRolesOnce(u.id).finally(() => {
          setIsSessionLoading(false);
          initialCheckDone.current = true;
        });
      } else {
        setIsSessionLoading(false);
        initialCheckDone.current = true;
      }
    });
    return () => subscription.unsubscribe();
  }, []);


  // Fetch client name + branding when activeClientId changes
  useEffect(() => {
    if (!activeClientId) {
      setActiveClientName(null);
      setBranding(defaultBranding);
      return;
    }

    supabase
      .from("clients")
      .select("business_name")
      .eq("id", activeClientId)
      .single()
      .then(({ data }) => {
        setActiveClientName(data?.business_name ?? null);
      });

    supabase
      .from("client_branding")
      .select("*")
      .eq("client_id", activeClientId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setBranding({
            logo_url: data.logo_url || "",
            primary_color: data.primary_color || "#3B82F6",
            secondary_color: data.secondary_color || "#06B6D4",
            company_name: data.company_name || "",
            welcome_message: data.welcome_message || "Welcome to your business dashboard",
            app_icon_url: (data as any).app_icon_url || "",
            pwa_icon_url: (data as any).pwa_icon_url || "",
            splash_logo_url: (data as any).splash_logo_url || "",
            app_display_name: (data as any).app_display_name || "",
            updated_at: (data as any).updated_at ?? null,
          });
        } else {
          setBranding(defaultBranding);
        }
      });
  }, [activeClientId]);

  return (
    <WorkspaceContext.Provider value={{
      viewMode, setViewMode,
      activeClientId, setActiveClientId,
      activeClientName,
      isAdmin, user, branding, userRole, employeeProfile, roles, rolesLoaded, isSessionLoading, sessionExpired, signOut,
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export const useWorkspace = () => useContext(WorkspaceContext);
