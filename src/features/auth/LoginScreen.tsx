"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Field, fieldA11y } from "@/components/forms/Field";
import { TitleBar } from "@/components/layout/TopBars";
import { logIn, logInWithGoogle } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import { hasErrors, validateEmail, type Errors } from "@/lib/validation";

type LoginField = "email" | "password";

export function LoginScreen({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors<LoginField>>({});
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const validate = (e = email, p = password): Errors<LoginField> => ({
    email: validateEmail(e),
    password: p ? undefined : "Enter your password.",
  });

  const finish = (name: string) => {
    toast(`Welcome back, ${name.split(" ")[0]}!`);
    router.replace(next);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validate();
    setErrors(found);
    if (hasErrors(found)) {
      (found.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    setPending(true);
    const result = await logIn(email, password);
    setPending(false);
    if (!result.ok) {
      setErrors({ email: result.error });
      emailRef.current?.focus();
      return;
    }
    finish(result.value.name);
  };

  return (
    <div className="screen auth fade">
      <TitleBar title="Log in" fallback="/welcome" />
      <div className="auth-intro">
        <h2 style={{ fontSize: 26 }}>Welcome back</h2>
        <p className="sub mt8">Log in to request things, message people and manage what you lend.</p>
      </div>

      <form className="pad" onSubmit={onSubmit} noValidate>
        <Field id="login-email" label="Email" error={errors.email}>
          <input
            ref={emailRef}
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="name@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (submitted) setErrors(validate(event.target.value, password));
            }}
            {...fieldA11y("login-email", errors.email)}
          />
        </Field>
        <Field id="login-password" label="Password" error={errors.password}>
          <input
            ref={passwordRef}
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (submitted) setErrors(validate(email, event.target.value));
            }}
            {...fieldA11y("login-password", errors.password)}
          />
        </Field>
        <div className="right tiny" style={{ marginTop: -4 }}>
          <Link className="link-btn" href="/forgot-password">
            Forgot password?
          </Link>
        </div>
        <button type="submit" className="btn btn-primary mt24" disabled={pending}>
          {pending ? "Logging in…" : "Log in"}
        </button>

        <div className="or">or</div>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            const result = await logInWithGoogle(next);
            if (!result.ok) {
              toast(result.error);
              setPending(false);
            }
          }}
        >
          Continue with Google
        </button>

        <p className="tiny auth-foot">
          New to BorrowHere?{" "}
          <Link
            className="link-btn"
            style={{ color: "var(--ink)" }}
            href={`/register?next=${encodeURIComponent(next)}`}
          >
            Create an account
          </Link>
        </p>
      </form>
    </div>
  );
}
