import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/ibm-plex-mono/latin-400.css";
import { GeistSans } from "geist/font/sans";

import { siteOrigin } from "./_lib/metadata";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: siteOrigin,
  title: { default: "AgentReplay", template: "%s · AgentReplay" },
  robots: { index: false, follow: false },
};

const themeBootstrap = `(() => {
  try {
    const theme = localStorage.getItem("agentreplay-theme");
    if (theme === "light" || theme === "dark" || theme === "system") {
      document.documentElement.dataset.theme = theme;
    }
  } catch {}
})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
