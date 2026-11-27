export default function WorkspaceLoading() {
  return (
    <main id="main-content" tabIndex={-1} className="workspace-main">
      <p className="workspace-load-status" role="status">
        Loading workspace…
      </p>
      <div className="workspace-loading" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </main>
  );
}
