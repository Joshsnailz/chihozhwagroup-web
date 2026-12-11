"use client";

import { Spinner } from "@/components/ui/spinner";
import { adminApi } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/http";
import type { AdminUser } from "@/lib/api/types";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface AdminSession {
  user: AdminUser;
  logout: () => Promise<void>;
}

const Context = createContext<AdminSession | null>(null);

export function useAdminSession() {
  const value = useContext(Context);
  if (!value) throw new Error("useAdminSession must be used inside AdminGuard");
  return value;
}

/**
 * Lets the admin pages render only for a signed-in admin. The check is
 * GET /api/admin/me; the server enforces the same rule on every admin call,
 * so this guard is for the person, not for security.
 */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<
    { kind: "checking" } | { kind: "in"; user: AdminUser } | { kind: "error"; message: string }
  >({ kind: "checking" });

  const check = useCallback(async () => {
    try {
      const user = await adminApi.me();
      setState({ kind: "in", user });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "The admin service is not reachable.",
      });
    }
  }, [router, pathname]);

  useEffect(() => {
    // The check runs once per mount; the route change after sign-in remounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } finally {
      router.replace("/admin/login");
    }
  }, [router]);

  if (state.kind === "checking") {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <Spinner /> Checking your session…
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center text-sm text-gray-600 dark:text-gray-300">
        <p className="font-medium text-gray-900 dark:text-white">The admin service could not be reached.</p>
        <p>{state.message}</p>
        <button
          type="button"
          onClick={() => {
            setState({ kind: "checking" });
            void check();
          }}
          className="rounded-lg bg-brand-500 px-4 py-2 font-medium text-white hover:bg-brand-600"
        >
          Try again
        </button>
      </div>
    );
  }
  return <Context.Provider value={{ user: state.user, logout }}>{children}</Context.Provider>;
}
