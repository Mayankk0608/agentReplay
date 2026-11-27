import { ProjectsPanel } from "./projects-panel";
import "./projects.css";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{
    workspace?: string | string[];
    project?: string | string[];
  }>;
}) {
  const { workspace, project } = await searchParams;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  return (
    <ProjectsPanel
      initialWorkspace={
        typeof workspace === "string" && uuid.test(workspace) ? workspace : ""
      }
      initialProject={
        typeof project === "string" && uuid.test(project) ? project : ""
      }
    />
  );
}
