import { AuthPreview } from "../../_components/auth-preview";

export const metadata = { title: "Create an account" };

export default function AccountPage() {
  return <AuthPreview screen="register" />;
}
