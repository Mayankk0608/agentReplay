"use client";

import {
  ArrowUpRight,
  Bell,
  ChevronRight,
  CircleHelp,
  Command,
  LayoutGrid,
  Folder,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Search,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Brand } from "../../_components/brand";
import { ThemeControl } from "../../_components/theme-control";
import { sampleRun } from "../../_lib/sample";

const navigation = [
  { label: "Overview", href: "/app", icon: LayoutGrid },
  { label: "Execution Traces", href: "/app/traces", icon: ListTree },
  { label: "Replay Studio", href: "/app/replay", icon: Play },
];

const searchEntries = [
  ...navigation,
  { label: `${sampleRun.id} · ${sampleRun.project}`, href: "/app/replay" },
  { label: "Documentation", href: "/docs" },
];

function dismissPopover(event: ReactKeyboardEvent<HTMLDetailsElement>) {
  if (event.key === "Escape" && event.currentTarget.open) {
    event.stopPropagation();
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  }
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const privateWorkspace = pathname.startsWith("/app/projects");
  const destinations = privateWorkspace
    ? [{ label: "Projects", href: "/app/projects", icon: Folder }]
    : [
        ...navigation,
        { label: "Projects", href: "/app/projects", icon: Folder },
      ];
  const entries = privateWorkspace
    ? [...destinations, { label: "Documentation", href: "/docs" }]
    : searchEntries;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const firstResult = useRef<HTMLAnchorElement>(null);
  const page = destinations.find(({ href }) => pathname === href);
  const matches = entries.filter(({ label }) =>
    label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!dialog.current?.open) dialog.current?.showModal();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <div
      className="workspace-theme workspace-shell"
      data-collapsed={collapsed}
      data-mobile-open={mobileOpen}
      onKeyDown={(event) => {
        if (event.key === "Escape" && mobileOpen && !dialog.current?.open) {
          setMobileOpen(false);
          sidebarToggle.current?.focus();
        }
      }}
    >
      <aside
        ref={sidebar}
        className="workspace-sidebar"
        id="workspace-navigation"
        onBlur={(event) => {
          if (
            mobileOpen &&
            event.relatedTarget !== sidebarToggle.current &&
            !event.currentTarget.contains(event.relatedTarget)
          ) {
            setMobileOpen(false);
          }
        }}
      >
        <div className="workspace-sidebar-brand">
          <Brand />
        </div>
        <div className="workspace-project">
          <span className="sample-project-mark" aria-hidden="true">
            {privateWorkspace ? "P" : "R"}
          </span>
          <div>
            <strong>{privateWorkspace ? "Projects" : sampleRun.project}</strong>
            <span>
              {privateWorkspace ? "Workspace management" : "Example workspace"}
            </span>
          </div>
        </div>
        <nav aria-label="Workspace navigation">
          {destinations.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={collapsed ? label : undefined}
              aria-current={pathname === href ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="workspace-sidebar-bottom">
          <Link
            href="/docs"
            aria-label="Help"
            title={collapsed ? "Help" : undefined}
          >
            <CircleHelp size={18} aria-hidden="true" /> <span>Help</span>
          </Link>
        </div>
      </aside>

      <div className="workspace-body">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button
              type="button"
              className="icon-button sidebar-desktop-toggle"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-controls="workspace-navigation"
              aria-expanded={!collapsed}
            >
              {collapsed ? (
                <PanelLeftOpen size={19} />
              ) : (
                <PanelLeftClose size={19} />
              )}
            </button>
            <button
              ref={sidebarToggle}
              type="button"
              className="icon-button sidebar-mobile-toggle"
              onClick={() => {
                setMobileOpen(!mobileOpen);
                if (!mobileOpen) {
                  window.requestAnimationFrame(() => {
                    const current =
                      sidebar.current?.querySelector<HTMLAnchorElement>(
                        'nav a[aria-current="page"]',
                      );
                    const first =
                      sidebar.current?.querySelector<HTMLAnchorElement>(
                        "nav a",
                      );
                    (current ?? first)?.focus();
                  });
                }
              }}
              onBlur={(event) => {
                if (
                  mobileOpen &&
                  !sidebar.current?.contains(event.relatedTarget)
                )
                  setMobileOpen(false);
              }}
              aria-label={mobileOpen ? "Close sidebar" : "Open sidebar"}
              aria-controls="workspace-navigation"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? (
                <PanelLeftClose size={19} />
              ) : (
                <PanelLeftOpen size={19} />
              )}
            </button>
            <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
              <Link href={privateWorkspace ? "/app/projects" : "/app"}>
                Workspace
              </Link>
              {page && (
                <>
                  <ChevronRight size={14} aria-hidden="true" />
                  <span aria-current="page">{page.label}</span>
                </>
              )}
            </nav>
          </div>
          <div className="workspace-actions">
            <button
              type="button"
              className="button search-trigger"
              onClick={() => {
                dialog.current?.showModal();
                search.current?.focus();
              }}
            >
              <Search size={16} aria-hidden="true" />
              <span className="search-trigger-label">Search workspace</span>
              <kbd aria-hidden="true">
                <Command size={12} /> K
              </kbd>
            </button>
            <ThemeControl />
            <details
              className="workspace-popover"
              name="workspace-popover"
              onKeyDown={dismissPopover}
            >
              <summary className="icon-button" aria-label="Notifications">
                <Bell size={18} />
              </summary>
              <div>
                <strong>Notifications</strong>
                <p>
                  {privateWorkspace
                    ? "No project alerts."
                    : "No alerts in this sample workspace."}
                </p>
              </div>
            </details>
            <details
              className="workspace-popover"
              name="workspace-popover"
              onKeyDown={dismissPopover}
            >
              <summary className="icon-button" aria-label="Account">
                <UserRound size={18} />
              </summary>
              <div>
                {privateWorkspace ? (
                  <Link href="/app/projects#profile">
                    Account settings{" "}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <strong>Demo visitor</strong>
                    <p>This workspace uses sample data.</p>
                    <Link href="/login">
                      View log in <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  </>
                )}
              </div>
            </details>
          </div>
        </header>
        {children}
      </div>

      <dialog
        ref={dialog}
        className="command-dialog"
        aria-labelledby="command-title"
        onClose={() => setQuery("")}
      >
        <header>
          <h2 id="command-title">Search workspace</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close search"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </header>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            firstResult.current?.click();
          }}
        >
          <label className="search-field">
            <Search size={17} aria-hidden="true" />
            <input
              ref={search}
              type="search"
              aria-label={
                privateWorkspace
                  ? "Search workspace pages"
                  : "Search pages and example runs"
              }
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                privateWorkspace
                  ? "Search workspace pages"
                  : "Search pages and example runs"
              }
            />
          </label>
        </form>
        {matches.length ? (
          <ul>
            {matches.map((entry, index) => (
              <li key={entry.label}>
                <Link
                  ref={index === 0 ? firstResult : undefined}
                  href={entry.href}
                  onClick={() => dialog.current?.close()}
                >
                  {entry.label}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="search-empty" role="status">
            No matching pages or runs.
          </p>
        )}
      </dialog>
    </div>
  );
}
