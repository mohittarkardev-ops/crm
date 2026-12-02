"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Layers, LogOut } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { SidebarShieldEmblem } from "@/components/ui/characters";
import { cn } from "@/lib/cn";
import type { NavBadgeCounts } from "@/lib/data/nav-badges";
import { MASTER_ITEMS, NAV_ITEMS, SETTINGS_ITEM, type NavItem } from "@/lib/nav";
import type { PermissionKey } from "@/lib/rbac/permissions";

const GROUPS: NavItem[][] = [
  NAV_ITEMS.slice(0, 10), // Core Operations
  NAV_ITEMS.slice(10, 13), // Tools & Analytics
  NAV_ITEMS.slice(13),     // Platform & Communications
  [SETTINGS_ITEM],        // Settings
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

const ROW = "flex h-8 w-full items-center gap-3 rounded-[4px] px-3 text-[13px] transition-colors duration-150";

function NavLink({ item, active, count }: { item: NavItem; active: boolean; count?: number }) {
  const Icon = item.icon;
  const hasBadge = typeof count === "number" && count > 0;
  const badgeLabel = count && count > 99 ? "99+" : count;

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={hasBadge ? `${item.label} (${badgeLabel} pending)` : item.label}
      className={cn(
        ROW,
        "group relative",
        active ? "bg-sidebar-active font-semibold text-ink" : "text-ink-muted hover:bg-sidebar-active/60 hover:text-ink",
      )}
    >
      {active && <span aria-hidden="true" className="absolute left-1 top-1.5 bottom-1.5 w-[3px] rounded-full bg-accent" />}
      <div className="relative shrink-0">
        <Icon
          size={16}
          strokeWidth={1.75}
          className={cn("transition-transform duration-150", !active && "group-hover:translate-x-0.5")}
          aria-hidden="true"
        />
        {hasBadge && (
          <span
            className="absolute -top-1 -right-1 flex size-2 rounded-full bg-negative ring-2 ring-sidebar"
            aria-hidden="true"
          />
        )}
      </div>
      <span className="truncate flex-1">{item.label}</span>
      {hasBadge && (
        <span
          className="ml-auto inline-flex h-4 min-w-[18px] items-center justify-center rounded-full bg-negative px-1.5 text-[10px] font-bold text-white shadow-xs transition-transform duration-150 group-hover:scale-105"
          aria-hidden="true"
        >
          {badgeLabel}
        </span>
      )}
    </Link>
  );
}

/**
 * Text sidebar (desktop) plus a bottom bar (small screens). Design.md section 3.
 * `allowed` is the list of permissions the signed-in person has; screens they cannot open are not shown.
 * `badges` displays live Instagram-style urgency counts on claims, quote requests, support, and notifications.
 */
export function Sidebar({ allowed, badges }: { allowed: PermissionKey[]; badges?: NavBadgeCounts }) {
  const pathname = usePathname();
  const visible = (item: NavItem) => allowed.includes(item.permission);
  const groups = GROUPS.map((group) => group.filter(visible)).filter((group) => group.length > 0);
  const visibleMasters = MASTER_ITEMS.filter(visible);
  const onMastersRoute = pathname.startsWith("/masters");
  const [mastersOpen, setMastersOpen] = useState(onMastersRoute);
  const mobileItems = NAV_ITEMS.slice(0, 5).filter(visible);

  const getBadgeCount = (href: string): number | undefined => {
    if (!badges) return undefined;
    if (href === "/claims") return badges.claims;
    if (href === "/quotes") return badges.quotes;
    if (href === "/support") return badges.support;
    if (href === "/notifications") return badges.notifications;
    return undefined;
  };

  return (
    <>
      <aside className="fade-up sticky top-4 hidden h-[calc(100vh-2rem)] w-60 shrink-0 flex-col rounded-card bg-sidebar p-3.5 shadow-card lg:flex">
        <Link href="/" className="group/brand mb-3.5 flex items-center gap-3 px-1">
          <SidebarShieldEmblem />
          <span className="leading-tight">
            <span className="block text-[15px] font-bold text-ink">SecureDrive</span>
            <span className="block text-[11px] text-ink-muted">CRM</span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex-1 overflow-y-auto pr-0.5">
          {groups.slice(0, 3).map((group, i) => (
            <div key={i} className={cn("space-y-0.5", i > 0 && "mt-2 border-t border-divider pt-2")}>
              {group.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={isActive(pathname, item.href)}
                  count={getBadgeCount(item.href)}
                />
              ))}
            </div>
          ))}

          {visibleMasters.length > 0 && (
            <div className="mt-2 border-t border-divider pt-2">
              <button
                type="button"
                aria-expanded={mastersOpen}
                onClick={() => setMastersOpen((v) => !v)}
                className={cn(
                  ROW,
                  "justify-between",
                  onMastersRoute
                    ? "bg-sidebar-active/80 font-semibold text-ink"
                    : "text-ink-muted hover:bg-sidebar-active/60 hover:text-ink",
                )}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Layers size={16} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">Master</span>
                </span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.75}
                  className={cn("shrink-0 text-ink-muted transition-transform duration-150", mastersOpen && "rotate-180 text-ink")}
                  aria-hidden="true"
                />
              </button>

              {mastersOpen && (
                <div className="mt-1 ml-3 space-y-0.5 border-l border-divider pl-2">
                  {visibleMasters.map((item) => (
                    <NavLink
                      key={item.href}
                      item={item}
                      active={isActive(pathname, item.href)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {groups[3] && groups[3].length > 0 && (
            <div className="mt-2 border-t border-divider pt-2 space-y-0.5">
              {groups[3].map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={isActive(pathname, item.href)}
                />
              ))}
            </div>
          )}
        </nav>

        <form action={signOut} className="mt-2.5 border-t border-divider pt-2.5">
          <button
            type="submit"
            className={cn(ROW, "text-ink-muted hover:bg-sidebar-active/60 hover:text-ink")}
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
            Sign out
          </button>
        </form>
      </aside>

      <nav
        aria-label="Main"
        className="glass fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-card px-2 py-2 shadow-card lg:hidden"
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href);
          const count = getBadgeCount(item.href);
          const hasBadge = typeof count === "number" && count > 0;
          const badgeLabel = count && count > 99 ? "99+" : count;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={hasBadge ? `${item.label} (${badgeLabel} pending)` : item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative grid size-11 place-items-center rounded-[4px]",
                active ? "bg-sidebar-active text-ink" : "text-ink-muted",
              )}
            >
              <div className="relative">
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                {hasBadge && (
                  <span
                    className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-negative px-1 text-[9px] font-extrabold text-white shadow ring-2 ring-surface"
                    aria-hidden="true"
                  >
                    {badgeLabel}
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
