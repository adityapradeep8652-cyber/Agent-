import { Plane } from "lucide-react";
import { isAuthEnabled } from "@/lib/session";

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <LoginForm hasErrorPromise={searchParams} />;
}

async function LoginForm({ hasErrorPromise }: { hasErrorPromise: Promise<{ error?: string }> }) {
  const params = await hasErrorPromise;
  const usingDefaultPassword = !process.env.PINPILOT_PASSWORD;
  if (!isAuthEnabled()) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="card max-w-sm p-8 text-center">
          <h1 className="text-xl font-extrabold">Password protection is off</h1>
          <p className="mt-2 text-sm text-stone-500">
            This single-admin deployment runs without a login (AUTH_MODE=off). Set AUTH_MODE=password and
            PINPILOT_PASSWORD to protect it.
          </p>
          <a href="/" className="btn btn-primary mt-5">Open dashboard</a>
        </div>
      </main>
    );
  }
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center justify-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#e60023] to-[#ff5a3c] text-white">
            <Plane size={20} />
          </span>
          <span className="text-xl font-extrabold">PinPilot AI</span>
        </div>
        <form action="/api/auth/login" method="post" className="card p-6">
          <h1 className="text-lg font-extrabold">Sign in</h1>
          <p className="mt-1 text-sm text-stone-500">Single-admin workspace.</p>
          {params.error && <p className="flash flash-err mt-4" role="alert">Incorrect password.</p>}
          <label className="label mt-4" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoFocus className="input" placeholder="••••••••" />
          <button type="submit" className="btn btn-primary mt-4 w-full">Sign in</button>
          {usingDefaultPassword && (
            <p className="hint mt-3">
              Demo default password: <b>pinpilot</b>. Set <code>PINPILOT_PASSWORD</code> in production.
            </p>
          )}
        </form>
      </div>
    </main>
  );
}
