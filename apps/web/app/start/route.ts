import { redirect } from "next/navigation";

export function GET() {
  redirect(process.env.AGENTREPLAY_API_ORIGIN ? "/app/projects" : "/app");
}
