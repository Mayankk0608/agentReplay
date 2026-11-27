import { ArrowUpRight, GitBranch } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { sampleRun } from "../_lib/sample";
import { Brand } from "./brand";
import "./auth.css";

const screens = {
  login: {
    title: "Log in",
    description:
      "Account sign-in will be available when authentication is connected.",
    password: true,
  },
  register: {
    title: "Create an account",
    description:
      "Registration and workspace setup will open when authentication is connected.",
    password: true,
  },
  recover: {
    title: "Recover your password",
    description:
      "Recovery email will be available when authentication is connected.",
    password: false,
  },
};

const active = {
  login: [
    "Continue to sign in",
    "Sign in with the AgentReplay identity provider.",
  ],
  register: [
    "Continue to registration",
    "Verify your email to create your first workspace.",
  ],
  recover: [
    "Open identity provider",
    "Choose Forgot Password on the sign-in page to request a reset email.",
  ],
};

const errors: Record<string, string> = {
  expired: "Your sign-in link expired. Start again.",
  verify: "Verify your email before signing in.",
  provider: "Sign-in could not be verified. Try again.",
  deleted: "This AgentReplay account has been deleted.",
};

export async function AuthPreview({
  screen,
  error,
}: {
  screen: keyof typeof screens;
  error?: string;
}) {
  await connection();
  const enabled = !!process.env.AGENTREPLAY_API_ORIGIN;
  const content = screens[screen];
  return (
    <main className="auth-preview" id="main-content" tabIndex={-1}>
      <section className="auth-form-pane" data-scheme="light">
        <Brand />
        <div className="auth-content">
          <h1>{content.title}</h1>
          {enabled ? (
            <>
              <p>{active[screen][1]}</p>
              {error && Object.hasOwn(errors, error) && (
                <p role="alert">{errors[error]}</p>
              )}
              <a
                href={`/api/v1/auth/start?intent=${screen}`}
                className="button button-primary"
              >
                {active[screen][0]}{" "}
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <p>
                <Link href="/app">Explore the demo workspace</Link>
              </p>
            </>
          ) : (
            <>
              <p id="account-preview-status">
                <strong>Account preview.</strong> {content.description}
              </p>
              <fieldset
                disabled
                className="auth-fields"
                aria-describedby="account-preview-status"
              >
                <legend className="sr-only">Account fields</legend>
                <label>
                  Email
                  <input type="email" />
                </label>
                {content.password && (
                  <label>
                    Password
                    <input type="password" />
                  </label>
                )}
              </fieldset>
              <Link
                href="/app"
                className="button button-primary auth-demo-action"
              >
                Explore the demo workspace{" "}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </>
          )}
          <nav className="auth-links" aria-label="Account screens">
            {screen !== "login" && <Link href="/login">Log in</Link>}
            {screen !== "register" && (
              <Link href="/register">Create an account</Link>
            )}
            {screen !== "recover" && (
              <Link href="/recover">Forgot password?</Link>
            )}
          </nav>
        </div>
      </section>
      <aside
        data-scheme="dark"
        className="auth-visual"
        aria-label="Synthetic trace preview"
      >
        <div>
          <div className="auth-visual-label">
            <GitBranch size={17} aria-hidden="true" /> Synthetic trace
          </div>
          <h2>Follow a failed decision.</h2>
          <code>
            {sampleRun.id} / {sampleRun.project}
          </code>
          <ol>
            {sampleRun.steps.map((step) => (
              <li key={step.name} data-failed={!!step.failed}>
                {step.name}
                {step.failed && <span>Failed</span>}
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </main>
  );
}
