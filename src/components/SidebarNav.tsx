"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ClipboardList,
  CalendarClock,
  PiggyBank,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  PlugZap,
  Settings,
  Sparkles,
  Wallet,
  Workflow,
} from "lucide-react";

const ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/pinterest", label: "Pinterest API", icon: PlugZap },
  { href: "/generate", label: "Generate pins", icon: Sparkles },
  { href: "/studio", label: "Ready to Post", icon: ClipboardList },
  { href: "/pins", label: "Review queue", icon: Inbox, badge: "pending" as const },
  { href: "/schedule", label: "Schedule", icon: CalendarClock, badge: "scheduled" as const },
  { href: "/boards", label: "Boards", icon: LayoutGrid },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/affiliate", label: "Amazon Affiliate", icon: PiggyBank },
  { href: "/automation", label: "Automation", icon: Workflow },
  { href: "/history", label: "History", icon: History },
  { href: "/costs", label: "Costs ₹0", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function SidebarNav({ pending, scheduled, mobile = false }: { pending: number; scheduled: number; mobile?: boolean }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className={mobile ? "flex gap-1 overflow-x-auto px-3 py-2" : "flex flex-col gap-1"}>
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const badge =
          item.badge === "pending" ? pending : item.badge === "scheduled" ? scheduled : 0;
        return (
          <Link key={item.href} href={item.href} className={`nav-link ${isActive(item.href) ? "active" : ""}`} style={mobile ? { whiteSpace: "nowrap" } : undefined}>
            <Icon size={17} strokeWidth={2.2} />
            {item.label}
            {badge > 0 && <span className="nav-badge">{badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
