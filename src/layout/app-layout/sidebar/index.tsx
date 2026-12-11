"use client";

import { Logo } from "@/components/brand/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  useSidebar,
} from "@/components/ui/sidebar";
import { HorizontalDotsIcon } from "@/icons";
import { cn } from "@/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, isActive } from "./nav";
import SidebarMenuItem from "./sidebar-menu-item";

export default function AppSidebar() {
  const { open, isMobile, isHovered } = useSidebar();
  const pathname = usePathname();
  const showContent = open || isHovered || isMobile;

  return (
    <Sidebar side="left" collapsible="icon">
      <SidebarHeader className="px-5 pt-5 pb-8">
        <Link
          href="/admin"
          className={cn("flex items-center", showContent ? "justify-start" : "justify-center")}
          aria-label="Chihozhwa Group admin, dashboard"
        >
          <Logo compact={!showContent} subtitle="Support admin" />
        </Link>
      </SidebarHeader>

      <SidebarContent className="overflow-y-auto px-5 duration-300 ease-linear">
        <nav aria-label="Admin" className="mb-6">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel
              className={cn(
                "mb-4 flex h-auto p-0 text-xs leading-5 text-gray-400 uppercase",
                showContent ? "justify-start" : "xl:justify-center",
              )}
            >
              {showContent ? "Menu" : <HorizontalDotsIcon />}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-1">
              {NAV_ITEMS.map((item) => (
                <SidebarMenuItem
                  key={item.path}
                  nav={item}
                  active={isActive(item, pathname)}
                  showContent={showContent}
                />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
