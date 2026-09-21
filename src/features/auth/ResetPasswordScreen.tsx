"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Field } from "@/components/forms/Field";
import { TitleBar } from "@/components/layout/TopBars";
import { authClient } from "@/lib/auth-client";
import { LIMITS } from "@/lib/validation";

export function ResetPasswordScreen({ token, routeError }: { token: string; routeError: boolean }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>(
    routeError || !token ? "This reset link is invalid or expired." : undefined,
  );
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token) return setError("This reset link is invalid or expired.");
    if (password.length < LIMITS.passwordMin) return setError(`Use at least ${LIMITS.passwordMin} characters.`);
    setPending(true);
    const result = await authClient.resetPassword({ newPassword: password, token });
    setPending(false);
    if (result.error) return setError(result.error.message || "This reset link is invalid or expired.");
    setDone(true);
    setError(undefined);
  };

  return (
    <div className="screen auth fade">
      <TitleBar title="Choose new password" fallback="/login" />
      <div className="auth-intro">
        <h2 style={{ fontSize: 26 }}>{done ? "Password updated" : "Set a new password"}</h2>
        <p className="sub mt8">
          {done ? "You can now log in with your new password." : "Use a password you do not reuse on other sites."}
        </p>
      </div>
      <div className="pad">
        {done ? (
          <Link className="btn btn-primary" href="/login">
            Log in
          </Link>
        ) : (
          <form onSubmit={(event) => void submit(event)}>
            <Field id="new-password" label="New password" error={error}>
              <input
                id="new-password"
                className="input"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <button className="btn btn-primary mt24" type="submit" disabled={pending || !token}>
              {pending ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
