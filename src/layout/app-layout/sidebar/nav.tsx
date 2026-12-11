import { ChatIcon, LayoutGridIcon, UsersIcon } from "@/icons";

export interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  /** Match the path exactly, not as a prefix. */
  exact?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", path: "/admin", icon: <LayoutGridIcon className="size-6" />, exact: true },
  { label: "Conversations", path: "/admin/conversations", icon: <ChatIcon className="size-6" /> },
  { label: "Customers", path: "/admin/customers", icon: <UsersIcon className="size-6" /> },
];

export function isActive(item: NavItem, pathname: string) {
  return item.exact
    ? pathname === item.path
    : pathname === item.path || pathname.startsWith(`${item.path}/`);
}
