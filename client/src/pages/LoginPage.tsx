import { useState, type SubmitEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import ThemeToggle from "../components/ThemeToggle";
import { signIn, useSession } from "../lib/auth-client";

export default function LoginPage() {
  const { data: session, isPending: sessionPending } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!sessionPending && session) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(null);
    setSubmitting(true);

    const { error } = await signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });

    setSubmitting(false);
    if (error) {
      setError(error.message ?? "Unable to sign in. Please try again.");
      return;
    }
    navigate("/", { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <ThemeToggle className="fixed right-4 top-4" />
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-surface p-6 shadow-sm"
      >
        <h1 className="text-xl font-semibold text-foreground">Sign in</h1>

        {error && (
          <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        <label className="block text-sm font-medium text-muted">
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="mt-1 block w-full rounded-md border border-border bg-surface-muted px-3 py-2 text-foreground focus:border-muted focus:outline-none focus:ring-1 focus:ring-muted"
          />
        </label>

        <label className="block text-sm font-medium text-muted">
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="mt-1 block w-full rounded-md border border-border bg-surface-muted px-3 py-2 text-foreground focus:border-muted focus:outline-none focus:ring-1 focus:ring-muted"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
        >
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
