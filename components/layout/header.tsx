"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Settings, Menu } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Navigation } from "./navigation";
import { ThemeToggle } from "@/components/theme-toggle";

export function Header() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo and Brand */}
        <Link href="/" className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <Sparkles className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="hidden font-bold sm:inline-block">ORACLE</span>
          <span className="hidden text-xs text-muted-foreground sm:inline-block">
            Calibrated Forecasting
          </span>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex md:items-center md:gap-4">
          <Navigation />
          <div className="flex items-center gap-2 border-l pl-4">
            <ThemeToggle />
            <Link href="/settings">
              <Button
                variant={pathname === "/settings" ? "default" : "ghost"}
                size="icon"
                className="h-10 w-10"
              >
                <Settings className="h-[18px] w-[18px]" />
                <span className="sr-only">Settings</span>
              </Button>
            </Link>
          </div>
        </div>

        {/* Mobile Menu Button */}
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

      {/* Mobile Navigation */}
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
            <div className="pt-2 border-t mt-2">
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
