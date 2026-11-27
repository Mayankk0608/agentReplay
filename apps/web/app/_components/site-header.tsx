"use client";

import { ArrowUpRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { publicNavigation } from "../_lib/catalog";
import { Brand } from "./brand";
import { ThemeControl } from "./theme-control";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="site-width site-header-inner">
        <Brand />
        <nav className="site-navigation" aria-label="Main navigation">
          {publicNavigation.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="site-header-actions">
          <ThemeControl />
          <Link className="login-link" href="/login">
            Log in
          </Link>
          <Link
            className="button button-primary header-cta"
            href="/start"
            prefetch={false}
          >
            Get started <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <button
            type="button"
            ref={toggle}
            className="icon-button mobile-navigation"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-controls="mobile-navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <nav
        id="mobile-navigation"
        className="site-mobile-panel"
        aria-label="Mobile navigation"
        hidden={!open}
      >
        {[
          ...publicNavigation,
          { label: "Log in", href: "/login" },
          { label: "Get started", href: "/start" },
        ].map(({ label, href }) => (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={pathname === href ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
