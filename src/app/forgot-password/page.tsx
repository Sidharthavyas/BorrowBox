"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Field } from "@/components/forms/Field";
import { TitleBar } from "@/components/layout/TopBars";
import { authClient } from "@/lib/auth-client";
import { validateEmail } from "@/lib/validation";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateEmail(email);
    if (found) return setError(found);
    setPending(true);
    await authClient.requestPasswordReset({ email: email.trim().toLowerCase(), redirectTo: "/reset-password" });
    setPending(false);
    setSent(true);
    setError(undefined);
  };

  return (
    <div className="screen auth fade">
      <TitleBar title="Reset password" fallback="/login" />
      <div className="auth-intro">
        <h2 style={{ fontSize: 26 }}>Forgot your password?</h2>
        <p className="sub mt8">Enter your email and we&apos;ll send a secure reset link if an account exists.</p>
      </div>
      <form className="pad" onSubmit={submit}>
        <Field id="reset-email" label="Email" error={error}>
          <input
            id="reset-email"
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <button className="btn btn-primary mt24" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send reset link"}
        </button>
        {sent ? <p className="tiny mt16">If that email is registered, a reset link has been sent.</p> : null}
        <p className="tiny auth-foot">
          <Link className="link-btn" href="/login">
            Back to login
          </Link>
        </p>
      </form>
    </div>
  );
}
