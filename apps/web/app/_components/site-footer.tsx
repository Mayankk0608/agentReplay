import Link from "next/link";
import { Brand } from "./brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-width site-footer-inner">
        <Brand />
        <nav aria-label="Footer navigation">
          <Link href="/product">Product</Link>
          <Link href="/docs">Documentation</Link>
          <Link href="/security">Security</Link>
          <Link href="/changelog">Changelog</Link>
        </nav>
      </div>
    </footer>
  );
}
