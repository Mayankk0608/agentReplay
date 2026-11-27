import Link from "next/link";
import { Brand } from "./_components/brand";

export default function NotFound() {
  return (
    <main id="main-content" className="fallback-page" tabIndex={-1}>
      <Brand />
      <h1>Page not found.</h1>
      <Link className="button button-primary" href="/">
        Return home
      </Link>
    </main>
  );
}
