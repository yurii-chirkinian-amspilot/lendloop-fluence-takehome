import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <main className="page-shell">
      <div className="card">
        <SignIn forceRedirectUrl="/dashboard" />
      </div>
    </main>
  );
}
