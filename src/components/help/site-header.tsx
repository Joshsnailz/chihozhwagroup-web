import { Logo } from "@/components/brand/logo";
import Link from "next/link";

const NAV = [
  { href: "/help#mobile", label: "Mobile" },
  { href: "/help#broadband", label: "Broadband" },
  { href: "/help#roaming", label: "Roaming" },
  { href: "/help#devices", label: "Devices" },
  { href: "/help#topics", label: "Help topics" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        <Link href="/help" aria-label="Chihozhwa Group, help and support home">
          <Logo subtitle="Help and support" />
        </Link>
        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-1 text-sm text-gray-600">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="rounded-lg px-3 py-2 hover:bg-gray-100 hover:text-gray-900"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-gray-200 bg-gray-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-gray-500 sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 Chihozhwa Group. A fictional company, made up for a case study.</p>
        <p>Products, people and accounts on this site are invented.</p>
      </div>
    </footer>
  );
}
