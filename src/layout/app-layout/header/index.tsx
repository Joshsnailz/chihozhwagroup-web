"use client";

import { useAdminSession } from "@/components/admin/admin-session";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { useSidebar } from "@/components/ui/sidebar";
import { useTheme } from "@/context/theme-context";
import {
  ChevronDownIcon,
  GlobeIcon,
  LogOutIcon,
  MenuTwoIcon,
  MoonIcon,
  SunIcon,
  XIcon,
} from "@/icons";
import { getInitials } from "@/utils";
import Link from "next/link";

export default function AppHeader() {
  const { openMobile, toggleSidebar } = useSidebar();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAdminSession();

  return (
    <header className="sticky top-0 z-40 flex w-full shrink-0 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex w-full items-center justify-between gap-3 px-3 py-3 xl:px-6 xl:py-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            className="text-gray-500 lg:size-11 dark:text-gray-400"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
          >
            {openMobile ? <XIcon className="size-6" /> : <MenuTwoIcon className="size-auto!" />}
          </Button>
          <Link href="/admin" className="xl:hidden" aria-label="Dashboard">
            <Logo compact />
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Button
            variant="outline"
            size="icon-lg"
            render={<Link href="/help" target="_blank" />}
            nativeButton={false}
            aria-label="Open the customer help page"
            title="Open the customer help page"
          >
            <GlobeIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-lg"
            aria-label={theme === "dark" ? "Use light mode" : "Use dark mode"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex items-center gap-2 rounded-lg text-gray-700 dark:text-gray-300"
              aria-label="Account menu"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                {getInitials(user.email.split("@")[0].replace(/[._-]/g, " ")) || "A"}
              </span>
              <span className="hidden max-w-48 truncate text-sm font-medium sm:block">
                {user.email}
              </span>
              <ChevronDownIcon className="size-5 text-gray-500" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={12} className="w-60 p-3">
              <div className="px-3 py-2">
                <span className="block text-xs text-gray-500 dark:text-gray-400">Signed in as</span>
                <span className="mt-0.5 block truncate text-sm font-medium text-gray-700 dark:text-gray-300">
                  {user.email}
                </span>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => void logout()}>
                <LogOutIcon />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
