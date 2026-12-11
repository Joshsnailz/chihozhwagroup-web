"use client";

import { AdminGuard } from "@/components/admin/admin-session";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import AppHeader from "@/layout/app-layout/header";
import AppSidebar from "@/layout/app-layout/sidebar";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminGuard>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <AppHeader />
          <div className="mx-auto w-full max-w-(--breakpoint-2xl) p-4 md:p-6">{children}</div>
        </SidebarInset>
      </SidebarProvider>
    </AdminGuard>
  );
}
