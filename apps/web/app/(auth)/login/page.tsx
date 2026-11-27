import { AuthPreview } from "../../_components/auth-preview";

export const metadata = { title: "Log in" };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return <AuthPreview screen="login" error={(await searchParams).error} />;
}
