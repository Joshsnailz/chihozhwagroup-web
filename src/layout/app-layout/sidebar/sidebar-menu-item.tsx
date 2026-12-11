"use client";

import { SidebarMenuItem as UiSidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/utils";
import Link from "next/link";
import type { NavItem } from "./nav";

export default function SidebarMenuItem({
  nav,
  active,
  showContent,
}: {
  nav: NavItem;
  active: boolean;
  showContent: boolean;
}) {
  return (
    <UiSidebarMenuItem>
      <Link
        href={nav.path}
        aria-current={active ? "page" : undefined}
        title={showContent ? undefined : nav.label}
        className={cn(
          "group menu-item",
          active ? "menu-item-active" : "menu-item-inactive",
          !showContent ? "xl:justify-center" : "xl:justify-start",
        )}
      >
        <span className={active ? "menu-item-icon-active" : "menu-item-icon-inactive"}>
          {nav.icon}
        </span>
        {showContent ? (
          <span className="menu-item-text">{nav.label}</span>
        ) : (
          <span className="sr-only">{nav.label}</span>
        )}
      </Link>
    </UiSidebarMenuItem>
  );
}
