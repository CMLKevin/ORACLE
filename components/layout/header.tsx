"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Settings, Menu, History, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Navigation } from "./navigation";
import { ThemeToggle } from "@/components/theme-toggle";

export function Header() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="flex items-center space-x-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-sm">
              <Sparkles className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold leading-none sm:text-base">
                ORACLE
              </p>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">
                Quant Forecast Operations
              </p>
            </div>
          </Link>
          <div className="hidden xl:flex items-center gap-2 pl-3">
            <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
              5-Layer Engine
            </Badge>
            <Badge variant="info" className="gap-1 text-[10px] uppercase tracking-wide">
              <ShieldCheck className="h-3 w-3" />
              Private Workspace
            </Badge>
          </div>
        </div>

        <div className="hidden md:flex md:items-center md:gap-4">
          <Navigation />
          <Link href="/history">
            <Button variant="outline" size="sm" className="gap-1.5">
              <History className="h-3.5 w-3.5" />
              Recent Runs
            </Button>
          </Link>
          <div className="flex items-center gap-2 border-l pl-3">
            <ThemeToggle />
            <Link href="/settings">
              <Button
                variant={pathname === "/settings" ? "default" : "ghost"}
                size="icon"
                className="h-9 w-9"
              >
                <Settings className="h-[18px] w-[18px]" />
                <span className="sr-only">Settings</span>
              </Button>
            </Link>
          </div>
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          <Menu className="h-5 w-5" />
          <span className="sr-only">Toggle menu</span>
        </Button>
      </div>

      {mobileMenuOpen && (
        <div className="border-t md:hidden">
          <div className="space-y-1 px-4 py-3">
            <MobileNavLink
              href="/"
              active={pathname === "/"}
              onClick={() => setMobileMenuOpen(false)}
            >
              New Forecast
            </MobileNavLink>
            <MobileNavLink
              href="/history"
              active={pathname === "/history"}
              onClick={() => setMobileMenuOpen(false)}
            >
              History
            </MobileNavLink>
            <MobileNavLink
              href="/guide"
              active={pathname === "/guide"}
              onClick={() => setMobileMenuOpen(false)}
            >
              User Guide
            </MobileNavLink>
            <MobileNavLink
              href="/methodology"
              active={pathname === "/methodology"}
              onClick={() => setMobileMenuOpen(false)}
            >
              Methodology
            </MobileNavLink>
            <MobileNavLink
              href="/settings"
              active={pathname === "/settings"}
              onClick={() => setMobileMenuOpen(false)}
            >
              Settings
            </MobileNavLink>
            <div className="mt-2 border-t pt-2">
              <div className="px-3 py-2">
                <Badge variant="info" className="w-full justify-center text-[10px] uppercase tracking-wide">
                  Private Quant Workspace
                </Badge>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-sm text-muted-foreground">Theme</span>
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function MobileNavLink({
  href,
  active,
  onClick,
  children,
}: {
  href: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "block rounded-md px-3 py-2 text-base font-medium",
        active
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {children}
    </Link>
  );
}
