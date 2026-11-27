# AgentReplay design system

**Status:** Phase 2 preview and design specification · **Date:** 25 November 2026

## Visual direction

Use Industrial Minimalism. The public site is spacious and editorial with asymmetric compositions. The application is a compact debugging workspace with dense tables, visible hierarchy and a clear path from a failed run to evidence. Use real interface footage, a labeled interactive trace, code and technical diagrams as primary visuals. Linear, Vercel and GitHub are quality references. Design original navigation, compositions and assets.

The internal wordmark is **agentreplay.** Use Geist with a Cobalt period where it has adequate contrast. Explore a geometric mark composed of an angular rewind stroke and an endpoint representing a replay step. Design the favicon as a readable one-color version of that mark. Reserve external use until the working name is resolved.

## Palette and semantic tokens

| Family | Shades | Roles |
|---|---|---|
| Obsidian | `#0C0D10`, `#14161A`, `#1B1E24`, `#282C34`, `#555B65` | Dark surfaces, text, controls and borders |
| Porcelain | `#B9B7B1`, `#D5D2CC`, `#E7E4DD`, `#F6F4EF`, `#FFFFFF` | Light surfaces, inverse text and neutral separation |
| Cobalt | `#2036A0`, `#2844C5`, `#3656E8`, `#718BFF`, `#C8D3FF` | Primary action, active navigation, focus, links, selection and execution paths |

Aim visually for a 60/30/10 balance across dominant neutral, secondary neutral and accent. Use panel surfaces and 1 px borders for hierarchy, reserving stronger borders for controls, focus and division. Use status text, an icon, shape and optional pattern. Example labels include Succeeded with a check, Failed with a cross, Warning with a triangle and Running with a progress marker. Use patterned gaps for missing data and a clearly labeled mismatch marker. Reserve all colors for the three brand families, including code and charts.

| Role token | Light | Dark |
|---|---|---|
| `--surface` | `#F6F4EF` | `#14161A` |
| `--surface-raised` | `#FFFFFF` | `#1B1E24` |
| `--surface-inset` | `#E7E4DD` | `#0C0D10` |
| `--text` | `#14161A` | `#F6F4EF` |
| `--text-muted` | `#555B65` | `#B9B7B1` |
| `--divider` | `#D5D2CC` | `#282C34` |
| `--control-border` | `#555B65` | `#B9B7B1` |
| `--link`, `--focus-ring` | `#3656E8` | `#718BFF` |
| `--action`, `--action-hover`, `--action-active` | `#3656E8` / `#2844C5` / `#2036A0` | Same |
| `--action-text` | `#FFFFFF` | `#FFFFFF` |
| `--selection` | `#C8D3FF` + `#14161A` text | `#282C34` + `#F6F4EF` text and Cobalt indicator |

White on Cobalt action is 5.75:1 and on its hover state is 7.71:1. Light-theme Cobalt on Porcelain is 5.23:1. Dark-theme Cobalt `#718BFF` on Obsidian is 5.90:1. Against `#282C34` it is 4.56:1. Use an accent outline for primary controls on dark surfaces when the fill alone falls below non-text contrast. Dividers are decorative and do not define interactive control boundaries. Check final composited pairs and states, including code highlighting, across themes.

Default the public site to Porcelain, Obsidian text and Cobalt actions with an Obsidian product demo surface. Default the application to Obsidian surfaces with Porcelain foreground. Apply light, dark and system preferences from persistent shared state before paint. Preserve explicit choices when moving between public and application routes. Test first paint, hydration and system preference changes.

## Typography, geometry and density

Use **Geist** for interface text and headings and **IBM Plex Mono** for technical labels, IDs, logs, code and execution metadata. Prefer weights 400, 500 and 600 and tight readable heading tracking. Use fluid scaling, text wrapping and optical hierarchy. Reserve uppercase for occasional short technical labels.

| Element | Reference size |
|---|---|
| Desktop hero | 72–96 px |
| Public section heading | 44–56 px |
| Application page heading | 28–32 px |
| Component heading | 16–20 px |
| Public body | 15–16 px |
| Dashboard body | 13–14 px |
| Technical text | 12–14 px |
| Metadata | 10–12 px |

Build on a 4 px base with preferred values 4, 8, 12, 16, 24, 32, 48, 64 and 96 px. Use 4 px input, 6 px button, 8 px card and 12 px modal radii. Keep shadows restrained. Public content uses a responsive twelve-column grid, a maximum width near 1,440 px and asymmetric layouts with generous negative space. The application uses a 248 px expanded sidebar, 64 px collapsed sidebar, 56 px top bar, 24–32 px content padding and functional sticky table headers.

## Public pages and navigation

Sticky 68 px navigation with 1 px bottom border. Left holds the brand, center contains Product, Developers, Integrations, Pricing and Documentation, and right contains Log in and Get started. Mobile uses an accessible menu with open/close and focus behavior.

Home begins with **Debug the unpredictable.** on the left. Right-side copy reads **Record every agent execution. Replay the moments that fail. Ship AI you can trust.** Actions are **Get started** and **View demo**. Below, an explicitly labeled interactive sample shows the timeline, graph and inspector with an available keyboard route. On narrow screens, retain headline, copy, actions and then demo in reading order.

Follow with the problem, recording, replay, AI diagnostics, regression testing, developer SDK example, framework/CI integrations, security and privacy, pricing or upcoming pricing, expandable FAQ, final CTA and structured footer. Public routes cover Product, Recording, Replay, AI Diagnostics, Regression Testing, Developers, Integrations, Pricing, Documentation, Security, Changelog, Contact, Privacy Policy, Terms of Service, Login, Registration, Password Recovery and custom 404/500 equivalents. Link to substantive pages when available. Only publish reviewed legal and security statements. Clearly label sample runs, workspaces and examples.

## Application shell and key screens

The shell includes collapsible sidebar, workspace switcher, project context, breadcrumbs, global search, command palette, notification area, account menu, theme switcher, and Help. Primary navigation includes Overview, Projects, Execution Traces, Replay Studio, AI Diagnostics, Regression Tests and Deployments. Management includes Integrations, API Keys and Settings. Introduce destinations as their functionality ships.

- **Overview** uses restrained metrics and charts for total and failed runs, success rate, average latency, tokens, estimated model cost, execution activity, failure categories, recent executions and project health. Include denominators and a concise chart summary. Display unavailable values without fabricated data.
- **Projects** includes project list, details and creation, agent framework, environment, SDK connection information, execution counts, health and settings. Require confirmation for deletion and state its effect on trace history.
- **Execution Traces** lists run ID, project, agent, model, environment, status, timestamp, duration, tokens and estimated cost. Include search, filters, sort, pagination, sticky headers, copy and authorized JSON export. Prefer URL-backed scope filters and keep payload content out of URLs. Define loading, empty, filtered-empty, error and retry states.
- **Identity and onboarding** use a split layout with an Obsidian technical visual and Porcelain form. On mobile use form-first reading order. Form inputs have labels, password visibility where relevant, inline errors and recovery. Follow account, workspace, project, framework, scoped key, SDK install, connection check and first run. Provide copy feedback and distinguish an authenticated SDK from one that has successfully ingested a run.
- **Diagnostics and regression** provide evidence links to event selection, verified or suspected labels, severity and readable details. User review shows fixture source, version, constraints and approved assertions. Surface report and CI status only when observed.
- **Deployments** represents verified gate results if integrated. Any empty, pending or unavailable state explains the actual condition and available action.

## Replay Studio

| Area | Content and interactions |
|---|---|
| Left | Execution tree, events, available checkpoints and failure markers. Keyboard navigation, collapsible groups and event selection. |
| Center | An explorable execution graph with selected path, node details, zoom/pan, minimap and fit. Represent incomplete trace edges explicitly. Future branches use their own execution labels. |
| Right | Selected step input, output, tool arguments, recorded results, metadata, timing, error and diagnostics. Provide structured and raw JSON, expandable values, syntax highlights, copy selection and whole payload. Label redaction, truncation, missing data and replay mismatches. |
| Bottom | Timeline and scrubbing, play/pause, previous/next, first/last, failure and checkpoint jumps, and playback speed. Show a time/sequence label and playback mode in accessible text. |

A single selected event ID coordinates graph, tree, timeline and inspector. Route-level event links open an authorized view and focus the relevant control when appropriate. Time jumps select the most relevant available event and acknowledge any missing data. Controls and resizable panel handles have accessible names and keyboard operation. Avoid stealing focus or issuing repetitive live announcements during autoplay. Pause or show completion visibly as appropriate. Expose **Save as regression test** when authorized and eligible.

Always put the actual mode and data origin near the execution title and the primary controls. Use **Recorded playback**, **Strict replay**, **Experimental execution** and **Live execution** as distinct text labels paired with an icon and stable layout. The browser can prepare authorized local strict replay and show its eligibility. Surface local results only when legitimately imported or reported. A playback action never starts an agent. Historical failure, incomplete capture, strict mismatch and currently running are distinct user-visible states. Branching, side-by-side comparison, breakpoints, bookmarks and annotations are later work.

## Motion and reusable states

Use CSS transitions for simple interactions and Motion for React where coordination warrants it. Easing is `cubic-bezier(0.22, 1, 0.36, 1)`.

| Interaction | Timing |
|---|---|
| Primary button hover | 220 ms |
| Button press | 100 ms |
| Card hover | 200 ms |
| Sidebar collapse | 240 ms |
| Dropdown | 160 ms |
| Modal | 200 ms |
| Tab indicator | 180 ms |
| Toast | 240 ms |
| Graph selection | 200 ms |
| Landing reveal | Up to 450 ms |

Primary hover lifts 1–2 px, darkens Cobalt, uses a restrained shadow and moves a relevant arrow about 3 px diagonally. Press scales to about 98%. Provide visible keyboard focus, spinner plus a meaningful pending label and a static disabled state. Secondary hover emphasizes border and background with minimal movement and shadow. Include link underlines, dropdowns, accordions, copy feedback, skeletons, dialogs and route loading where useful. Under `prefers-reduced-motion`, remove translate/scale and nonessential animated reveals and preserve immediate visual state changes. Keep large tables and inactive graph nodes steady.

## Responsive, accessibility and global UX

| Viewport | Behavior |
|---|---|
| 1,440 px | Full application workspace, resizable Studio panels and dense run tables. |
| 1,024 px | Compact navigation and transport controls. Collapse the sidebar or overlay the inspector as space requires. |
| 768 px | Collapsible sidebar, compact navigation and switchable tree, graph and detail panels. |
| 375 px | Stacked public layouts, accessible mobile menu, monitoring, project/trace browsing and alerts. Event list and detail are the default simplified Studio, with compact transport and graph access if usable. |

Target WCAG 2.2 AA. Use semantic HTML, skip links, keyboard navigation, labels, accessible names, visible focus, keyboard-accessible shortcuts and tooltips, modal focus trapping/restoration, Escape, accessible status announcements and adequate targets and contrast. Offer readable chart summaries and a graph-independent event navigation path. Test zoom, reflow, viewport widths, reduced motion, screen reader names and keyboard workflows. Automated axe checks accompany manual checks.

| Surface | Shared behaviors as needed |
|---|---|
| Public | Persistent theme, sticky and mobile navigation, long-page back-to-top, expandable FAQ, form validation/success, and privacy-conscious UTM handling. Add consent UI and preferences when a configured data use requires them. |
| Documentation | Site/docs search with suggestions and no results, sticky sidebar, table of contents, anchors, scroll progress, copy/syntax highlighting, previous/next, updated dates, and print styling. Include actual SDK quick start, API reference, limitations, security and troubleshooting. |
| Application and forms | Ctrl/Cmd+K, breadcrumbs, global search and shortcuts reference, Help, toast and accessible notifications, confirmations, unsaved changes, offline/reconnection, session expiry and clear loading/empty/error/retry states. Provide print styling for reports when relevant. |
| All | Custom error pages, keyboard focus, hover/active/disabled states, meaningful skeletons and route feedback. Keep Help integrated in the debugger. An optional public contact affordance may link to contact details. |

## Design restrictions and release checks

Avoid generic SaaS templates, decorative gradients, purple treatments, glassmorphism, neon glows, AI spheres and robots, generic stock images, excessive pills, oversized rounding, repeated three-card sections, decorative badges/icons, dashboard whitespace, fabricated testimonials/logos/activity/statistics and generic copy. Avoid continuous background motion, custom cursors, scroll hijacking and excessive parallax. Customize any component library styling. Vary compositions only when hierarchy or content benefits.

Public routes use unique metadata, descriptive titles, descriptions, canonical URLs, Open Graph, sitemap, robots directives, favicon and appropriate structured data. Exclude private application pages from indexing and keep data behind authorization. Lazy-load graph and editor bundles on relevant routes, optimize fonts, debounce search, cancel stale requests and verify caching/deduplication and responsive image behavior. Record rendered screenshots and verify real controls at representative sizes before marking visual work complete.


## Phase 2 preview

The landing page and workspace reuse the same synthetic recording. Step selection synchronizes the ordered events, graph, inspector and playback control. On narrow containers, Steps, Graph and Inspector switch in place. The preview's transport advances through the events for inspection. The rail maps elapsed time from zero to the recorded duration. The arrow keys move between event starts, and Home and End reach the recording boundaries. Jump to failure opens and focuses the selected evidence.

The theme picker offers role-based Default, explicit Light and Dark, and System. The site and workspace share the saved preference. Fixed Obsidian demo surfaces and the Porcelain account form pane retain their own semantic colors. The account layouts leave credential fields disabled until authentication is connected.

The workspace navigation presents Overview, Execution Traces and Replay Studio. The command palette searches those destinations, the sample run and Documentation. Future navigation and project controls will appear when the corresponding services are available.
