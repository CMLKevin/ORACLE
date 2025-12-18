"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, Plus, BookOpen, FileText } from "lucide-react";

import { cn } from "@/lib/utils";

const navItems = [
  {
    href: "/",
    label: "New Forecast",
    icon: Plus,
  },
  {
    href: "/history",
    label: "History",
    icon: History,
  },
  {
    href: "/guide",
    label: "Guide",
    icon: BookOpen,
  },
  {
    href: "/methodology",
    label: "Methodology",
    icon: FileText,
  },
];

export function Navigation() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center space-x-1">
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
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
