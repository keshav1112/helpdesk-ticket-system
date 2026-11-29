import { useSession } from "../lib/auth-client";

export default function HomePage() {
  const { data: session } = useSession();

  return (
    <div>
      <h1 className="text-2xl font-semibold text-foreground">Home</h1>
      <p className="mt-2 text-muted-foreground">Welcome back, {session?.user.name}.</p>
    </div>
  );
}
