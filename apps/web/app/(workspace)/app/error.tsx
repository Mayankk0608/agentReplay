"use client";

import Link from "next/link";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" tabIndex={-1} className="workspace-main">
      <section
        className="workspace-state"
        aria-labelledby="workspace-error-title"
      >
        <header className="workspace-heading" role="alert">
          <h1 id="workspace-error-title">The workspace couldn’t load.</h1>
          <p>Retry this page or open the workspace overview.</p>
        </header>
        <div className="inline-links">
          <button
            type="button"
            className="button button-primary"
            onClick={reset}
          >
            Retry
          </button>
          <Link href="/app">Workspace overview</Link>
        </div>
      </section>
    </main>
  );
}
