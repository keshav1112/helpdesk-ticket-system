import { Role } from "core";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import ThemeToggle from "./ThemeToggle";
import { signOut, useSession } from "../lib/auth-client";

export default function Navbar() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <header className="border-b border-border bg-surface">
      <nav className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="text-lg font-semibold text-foreground">
            Helpdesk
          </Link>
          {session?.user.role === Role.admin && (
            <Link
              to="/users"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Users
            </Link>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">{session?.user.name}</span>
          <ThemeToggle />
          <button
            type="button"
            onClick={handleSignOut}
            disabled={pending}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-hover hover:text-foreground disabled:opacity-50"
          >
            Sign out
          </button>
        </div>
      </nav>
    </header>
  );
}
