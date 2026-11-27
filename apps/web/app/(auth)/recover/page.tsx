import { AuthPreview } from "../../_components/auth-preview";

export const metadata = { title: "Recover your password" };

export default function AccountPage() {
  return <AuthPreview screen="recover" />;
}
