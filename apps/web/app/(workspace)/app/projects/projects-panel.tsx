"use client";

import { ArrowRight, Copy, Folder, KeyRound, Plus } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { ApiError, api } from "../../../_lib/api";
import { ProjectActivity } from "./project-activity";
import { RecordedRuns } from "./recorded-runs";
import { RegressionSuites } from "./regression-suites";

type Profile = { id: string; email: string; name: string; csrfToken: string };
type Workspace = { id: string; name: string; role: string };
type ProjectInput = {
  name: string;
  slug: string;
  framework: string;
  environment: string;
};
type Project = ProjectInput & { id: string; workspace_id: string };
type Member = { user_id: string; name: string; role: string };
type Key = {
  id: string;
  label: string;
  masked: string;
  expires_at: string;
  revoked_at: string | null;
  checked_at: string | null;
};
type IssuedKey = Key & { token: string };

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "The request could not be completed.";
}

function field(data: FormData, name: string) {
  return String(data.get(name) ?? "");
}

function ProjectFields({ project }: { project?: Project }) {
  return (
    <div className="project-fields">
      <label>
        Project name
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={project?.name}
        />
      </label>
      <label>
        Slug
        <input
          name="slug"
          required
          maxLength={64}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          defaultValue={project?.slug}
        />
      </label>
      <label>
        Framework
        <input
          name="framework"
          required
          maxLength={40}
          defaultValue={project?.framework ?? "Python"}
        />
      </label>
      <label>
        Environment
        <input
          name="environment"
          required
          maxLength={40}
          defaultValue={project?.environment ?? "development"}
        />
      </label>
    </div>
  );
}

function projectInput(data: FormData): ProjectInput {
  return {
    name: field(data, "name"),
    slug: field(data, "slug"),
    framework: field(data, "framework"),
    environment: field(data, "environment"),
  };
}

export function ProjectsPanel({
  initialWorkspace,
  initialProject,
}: {
  initialWorkspace: string;
  initialProject: string;
}) {
  const [profile, setProfile] = useState<Profile>();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState(initialWorkspace);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(initialProject);
  const [members, setMembers] = useState<Member[]>([]);
  const [keys, setKeys] = useState<Key[]>([]);
  const [issued, setIssued] = useState<IssuedKey>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sessionRequired, setSessionRequired] = useState(false);
  const [reload, setReload] = useState(0);

  const workspace = workspaces.find((item) => item.id === workspaceId);
  const manager = workspace?.role === "owner" || workspace?.role === "admin";
  const project = projects.find((item) => item.id === projectId);
  const workspacePath = `/workspaces/${workspaceId}`;
  const projectPath = `/projects/${projectId}`;
  const verifiedConnection = keys.some(
    (key) =>
      key.checked_at &&
      !key.revoked_at &&
      new Date(key.expires_at) > new Date(),
  );

  useEffect(() => {
    if (!workspace) return;
    const current = new URL(window.location.href);
    const previous = current.search;
    current.searchParams.set("workspace", workspace.id);
    if (project) current.searchParams.set("project", project.id);
    if (current.search !== previous)
      window.history.replaceState(null, "", current);
  }, [project, workspace]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const user = await api<Profile>("/me", { signal });
        const list = await api<Workspace[]>("/workspaces", { signal });
        if (signal.aborted) return;
        setProfile(user);
        setWorkspaces(list);
        setWorkspaceId((current) =>
          list.some((item) => item.id === current)
            ? current
            : (list[0]?.id ?? ""),
        );
      } catch (failure) {
        if (signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401)
          setSessionRequired(true);
        else setError(message(failure));
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      api<Project[]>(`${workspacePath}/projects`, { signal }),
      manager
        ? api<Member[]>(`${workspacePath}/members`, { signal })
        : Promise.resolve([]),
    ])
      .then(([list, people]) => {
        if (signal.aborted) return;
        setProjects(list);
        setMembers(people);
        setProjectId((current) =>
          list.some((item) => item.id === current)
            ? current
            : (list[0]?.id ?? ""),
        );
      })
      .catch((failure) => {
        if (!signal.aborted) setError(message(failure));
      });
    return () => controller.abort();
  }, [workspace, workspacePath, manager, reload]);

  useEffect(() => {
    if (!project || !manager) return;
    const controller = new AbortController();
    const { signal } = controller;
    void api<Key[]>(`${projectPath}/keys`, { signal })
      .then((list) => {
        if (!signal.aborted) setKeys(list);
      })
      .catch((failure) => {
        if (!signal.aborted) setError(message(failure));
      });
    return () => controller.abort();
  }, [project, projectPath, manager, reload]);

  async function perform(action: () => Promise<string>) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      setNotice(await action());
      setReload((previous) => previous + 1);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401)
        setSessionRequired(true);
      else setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function mutate<T>(path: string, method: string, body?: unknown) {
    return api<T>(path, { method, csrf: profile?.csrfToken, body });
  }

  function submit(
    event: FormEvent<HTMLFormElement>,
    action: (data: FormData) => Promise<string>,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void perform(() => action(data));
  }

  function selectProject(id: string) {
    setIssued(undefined);
    setKeys([]);
    setProjectId(id);
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${label} copied.`);
    } catch {
      setError("Clipboard access is unavailable. Select the value to copy it.");
    }
  }

  return (
    <main
      className="workspace-main projects-page"
      id="main-content"
      tabIndex={-1}
    >
      <header className="projects-heading">
        <div>
          <h1>Projects</h1>
          <p>Manage workspace access and connect a recording client.</p>
        </div>
        {profile && (
          <button
            className="button button-secondary"
            disabled={busy}
            onClick={() =>
              void perform(async () => {
                const result = await mutate<{ providerLogout: string }>(
                  "/auth/logout",
                  "POST",
                );
                window.location.assign(result.providerLogout);
                return "Signed out.";
              })
            }
          >
            Sign out
          </button>
        )}
      </header>
      {error && (
        <p className="projects-feedback" role="alert">
          {error}{" "}
          <button
            className="text-link"
            onClick={() => {
              setError("");
              setReload(reload + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      {notice && (
        <p className="projects-feedback" role="status">
          {notice}
        </p>
      )}
      {loading && <p role="status">Loading workspaces…</p>}
      {sessionRequired && (
        <section
          className="project-welcome"
          aria-labelledby="workspace-welcome"
        >
          <h2 id="workspace-welcome">Open your workspace</h2>
          <p>
            Sign in to view your recordings, or create an account and connect a
            Python agent.
          </p>
          <div className="project-welcome-actions">
            <Link href="/login" className="button button-primary">
              Log in <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/register" className="button button-secondary">
              Create account
            </Link>
            <Link href="/app">Explore the demo</Link>
          </div>
        </section>
      )}

      {!sessionRequired && profile && (
        <div className="projects-grid project-console">
          <section
            className="projects-section"
            aria-labelledby="workspace-heading"
          >
            <h2 id="workspace-heading">Workspaces</h2>
            {workspaces.length === 0 && (
              <p>Create a workspace to organize your first project.</p>
            )}
            {workspaces.length > 0 && (
              <label>
                Active workspace
                <select
                  value={workspaceId}
                  disabled={busy}
                  onChange={(event) => {
                    setProjects([]);
                    setMembers([]);
                    selectProject("");
                    const url = new URL(window.location.href);
                    url.searchParams.delete("project");
                    window.history.replaceState(null, "", url);
                    setWorkspaceId(event.target.value);
                  }}
                >
                  {workspaces.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name} · {item.role}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <details open={workspaces.length === 0}>
              <summary>Create workspace</summary>
              <form
                onSubmit={(event) =>
                  submit(event, async (data) => {
                    const created = await mutate<Workspace>(
                      "/workspaces",
                      "POST",
                      { name: field(data, "workspaceName") },
                    );
                    setWorkspaces((list) => [...list, created]);
                    setProjects([]);
                    setMembers([]);
                    selectProject("");
                    setWorkspaceId(created.id);
                    return "Workspace created.";
                  })
                }
              >
                <label>
                  Workspace name
                  <input name="workspaceName" required maxLength={80} />
                </label>
                <button className="button button-secondary" disabled={busy}>
                  <Plus size={15} aria-hidden="true" /> Create workspace
                </button>
              </form>
            </details>

            {workspace && (
              <section
                className="projects-subsection"
                aria-labelledby="project-list"
              >
                <h2 id="project-list">Project list</h2>
                {projects.length ? (
                  <ul className="project-list">
                    {projects.map((item) => (
                      <li key={item.id}>
                        <button
                          aria-pressed={item.id === projectId}
                          disabled={busy}
                          onClick={() => {
                            if (item.id !== projectId) selectProject(item.id);
                          }}
                        >
                          <Folder size={15} aria-hidden="true" />
                          <span>
                            {item.name}
                            <small>
                              {item.slug} · {item.environment}
                            </small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No projects in this workspace.</p>
                )}
                {manager && (
                  <details>
                    <summary>Create project</summary>
                    <form
                      onSubmit={(event) =>
                        submit(event, async (data) => {
                          const created = await mutate<Project>(
                            `${workspacePath}/projects`,
                            "POST",
                            projectInput(data),
                          );
                          setProjects((list) => [...list, created]);
                          selectProject(created.id);
                          return "Project created.";
                        })
                      }
                    >
                      <ProjectFields />
                      <button className="button button-primary" disabled={busy}>
                        Create project{" "}
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    </form>
                  </details>
                )}
              </section>
            )}
          </section>

          <section
            className="projects-section project-detail"
            aria-labelledby="project-heading"
          >
            <h2 id="project-heading">{project?.name ?? "Project details"}</h2>
            {!project && (
              <p>
                Select a project to view its settings and connection status.
              </p>
            )}
            {project && (
              <>
                <p>
                  {project.framework} · {project.environment}{" "}
                  <code>{project.slug}</code>
                </p>
                <p className="project-id">
                  <code>{project.id}</code>{" "}
                  <button
                    className="icon-button"
                    aria-label="Copy project ID"
                    onClick={() => void copy(project.id, "Project ID")}
                  >
                    <Copy size={15} aria-hidden="true" />
                  </button>
                </p>
                <nav className="project-jump" aria-label="Project sections">
                  <a href="#project-overview">Activity</a>
                  <a href="#execution-history">Execution history</a>
                  {manager && <a href="#ingestion-keys">Ingestion keys</a>}
                </nav>
                <ProjectActivity
                  key={project.id}
                  project={project.id}
                  revision={reload}
                  connection={
                    manager
                      ? verifiedConnection
                        ? "verified"
                        : "pending"
                      : undefined
                  }
                />
                <RecordedRuns
                  key={project.id}
                  project={project.id}
                  onRefresh={() => setReload((value) => value + 1)}
                />
                {workspace?.role !== "viewer" && (
                  <RegressionSuites
                    key={`suites-${project.id}`}
                    project={project.id}
                  />
                )}
                {manager && (
                  <>
                    <details key={project.id}>
                      <summary>Project settings</summary>
                      <form
                        onSubmit={(event) =>
                          submit(event, async (data) => {
                            await mutate(
                              projectPath,
                              "PATCH",
                              projectInput(data),
                            );
                            return "Project settings saved.";
                          })
                        }
                      >
                        <ProjectFields project={project} />
                        <button
                          className="button button-secondary"
                          disabled={busy}
                        >
                          Save project
                        </button>
                      </form>
                      <button
                        className="text-link"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Delete this project, its keys, and all associated traces?",
                            )
                          ) {
                            void perform(async () => {
                              await mutate(projectPath, "DELETE");
                              selectProject("");
                              return "Project deleted.";
                            });
                          }
                        }}
                      >
                        Delete project
                      </button>
                    </details>
                    <section
                      className="projects-subsection"
                      aria-labelledby="keys-title"
                      id="ingestion-keys"
                    >
                      <h2 id="keys-title">
                        <KeyRound size={18} aria-hidden="true" /> Ingestion keys
                      </h2>
                      <p>
                        {verifiedConnection
                          ? "SDK connection authenticated."
                          : "Awaiting SDK connection check."}{" "}
                        A connection check confirms credentials.
                      </p>
                      <form
                        onSubmit={(event) =>
                          submit(event, async (data) => {
                            setIssued(
                              await mutate<IssuedKey>(
                                `${projectPath}/keys`,
                                "POST",
                                { label: field(data, "keyLabel") },
                              ),
                            );
                            return "Ingestion key created.";
                          })
                        }
                      >
                        <label>
                          Key label
                          <input name="keyLabel" required maxLength={80} />
                        </label>
                        <button
                          className="button button-primary"
                          disabled={busy}
                        >
                          Issue key <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </form>
                      {issued && (
                        <div className="key-receipt">
                          <p>
                            Copy this key now. It is shown once and expires in
                            90 days.
                          </p>
                          <output aria-label="New ingestion key">
                            <code>{issued.token}</code>
                          </output>
                          <button
                            className="button button-secondary"
                            onClick={() =>
                              void copy(issued.token, "Ingestion key")
                            }
                          >
                            Copy key
                          </button>
                          <button
                            className="text-link"
                            onClick={() => setIssued(undefined)}
                          >
                            Hide key
                          </button>
                        </div>
                      )}
                      {keys.length > 0 && (
                        <ul className="project-list keys-list">
                          {keys.map((key) => (
                            <li key={key.id}>
                              <span>
                                {key.label} <code>{key.masked}</code>
                                <small>
                                  {key.revoked_at
                                    ? "Revoked"
                                    : `Expires ${key.expires_at.slice(0, 10)}`}
                                </small>
                              </span>
                              {!key.revoked_at && (
                                <div>
                                  <button
                                    className="text-link"
                                    disabled={busy}
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          "Rotate this key and revoke the current value?",
                                        )
                                      ) {
                                        void perform(async () => {
                                          setIssued(
                                            await mutate<IssuedKey>(
                                              `${projectPath}/keys/${key.id}/rotate`,
                                              "POST",
                                              { label: key.label },
                                            ),
                                          );
                                          return "Ingestion key rotated.";
                                        });
                                      }
                                    }}
                                  >
                                    Rotate
                                  </button>
                                  <button
                                    className="text-link"
                                    disabled={busy}
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          "Revoke this key? Recording clients will need another key.",
                                        )
                                      ) {
                                        void perform(async () => {
                                          await mutate(
                                            `${projectPath}/keys/${key.id}`,
                                            "DELETE",
                                          );
                                          setIssued(undefined);
                                          return "Ingestion key revoked.";
                                        });
                                      }
                                    }}
                                  >
                                    Revoke
                                  </button>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </>
                )}
              </>
            )}
          </section>

          {manager && workspace && (
            <section
              className="projects-section"
              aria-labelledby="members-heading"
              id="members"
            >
              <h2 id="members-heading">Members</h2>
              <ul className="project-list keys-list">
                {members.map((member) => (
                  <li key={member.user_id}>
                    <span>
                      {member.name} <small>{member.role}</small>
                    </span>
                    {workspace.role === "owner" && member.role !== "owner" && (
                      <div>
                        <button
                          className="text-link"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Transfer ownership to ${member.name}?`,
                              )
                            ) {
                              void perform(async () => {
                                await mutate(
                                  `${workspacePath}/transfer`,
                                  "POST",
                                  { user_id: member.user_id },
                                );
                                return "Ownership transferred.";
                              });
                            }
                          }}
                        >
                          Transfer ownership
                        </button>
                        <button
                          className="text-link"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Remove ${member.name} from this workspace?`,
                              )
                            ) {
                              void perform(async () => {
                                await mutate(
                                  `${workspacePath}/members/${member.user_id}`,
                                  "DELETE",
                                );
                                return "Member removed.";
                              });
                            }
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {workspace.role === "owner" && (
                <details>
                  <summary>Manage members and workspace</summary>
                  <form
                    onSubmit={(event) =>
                      submit(event, async (data) => {
                        await mutate(`${workspacePath}/members`, "POST", {
                          user_id: field(data, "memberId"),
                          role: field(data, "role"),
                        });
                        return "Membership saved.";
                      })
                    }
                  >
                    <label>
                      Account ID
                      <input name="memberId" maxLength={36} required />
                    </label>
                    <label>
                      Role
                      <select name="role">
                        <option value="viewer">Viewer</option>
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    </label>
                    <button className="button button-secondary" disabled={busy}>
                      Save membership
                    </button>
                  </form>
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Delete this workspace, including all projects, keys, and traces?",
                        )
                      ) {
                        void perform(async () => {
                          await mutate(workspacePath, "DELETE");
                          setWorkspaceId("");
                          selectProject("");
                          return "Workspace deleted.";
                        });
                      }
                    }}
                  >
                    Delete workspace
                  </button>
                </details>
              )}
            </section>
          )}

          <section
            className="projects-section"
            aria-labelledby="profile-heading"
            id="profile"
          >
            <h2 id="profile-heading">Account</h2>
            <p>{profile.email}</p>
            <p className="project-id">
              <code>{profile.id}</code>{" "}
              <button
                className="icon-button"
                aria-label="Copy account ID"
                onClick={() => void copy(profile.id, "Account ID")}
              >
                <Copy size={15} aria-hidden="true" />
              </button>
            </p>
            <form
              key={profile.id}
              onSubmit={(event) =>
                submit(event, async (data) => {
                  setProfile(
                    await mutate<Profile>("/me", "PATCH", {
                      name: field(data, "profileName"),
                    }),
                  );
                  return "Profile saved.";
                })
              }
            >
              <label>
                Display name
                <input
                  name="profileName"
                  defaultValue={profile.name}
                  required
                  maxLength={120}
                />
              </label>
              <button className="button button-secondary" disabled={busy}>
                Save profile
              </button>
            </form>
            <button
              className="text-link"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Delete your AgentReplay account and revoke its sessions?",
                  )
                ) {
                  void perform(async () => {
                    const result = await mutate<{ providerLogout: string }>(
                      "/me",
                      "DELETE",
                    );
                    window.location.assign(result.providerLogout);
                    return "Account deleted.";
                  });
                }
              }}
            >
              Delete account
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
