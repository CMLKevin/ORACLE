"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, Plus, BookOpen, FileText } from "lucide-react";

import { cn } from "@/lib/utils";

const navItems = [
  {
    href: "/",
    label: "Create",
    hint: "New forecast setup",
    icon: Plus,
  },
  {
    href: "/history",
    label: "Portfolio",
    hint: "Forecast ledger",
    icon: History,
  },
  {
    href: "/guide",
    label: "Guide",
    hint: "Usage patterns",
    icon: BookOpen,
  },
  {
    href: "/methodology",
    label: "Method",
    hint: "Pipeline details",
    icon: FileText,
  },
];

export function Navigation() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1">
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/"
            : pathname.startsWith(item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.hint}
            className={cn(
              "flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-all",
              isActive
                ? "border-primary/35 bg-primary/10 text-primary shadow-sm"
                : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/70 hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
