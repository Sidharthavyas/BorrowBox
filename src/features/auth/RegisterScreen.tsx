"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Field, fieldA11y } from "@/components/forms/Field";
import { TitleBar } from "@/components/layout/TopBars";
import { Icon } from "@/components/ui/Icon";
import { DEFAULT_CATALOG, loadMarketplaceCatalog, type MarketplaceCatalog } from "@/lib/catalog";
import { areasForCity } from "@/lib/data/places";
import { logInWithGoogle, registerAccount } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import { LIMITS, hasErrors, validateEmail, validatePersonName, validatePhone, type Errors } from "@/lib/validation";

type RegisterField = "name" | "email" | "phone" | "city" | "area" | "password";

interface Values {
  name: string;
  email: string;
  phone: string;
  city: string;
  area: string;
  password: string;
}

function validate(values: Values): Errors<RegisterField> {
  return {
    name: validatePersonName(values.name),
    email: validateEmail(values.email),
    phone: validatePhone(values.phone),
    city: values.city.trim().length >= 2 ? undefined : "Enter your city.",
    area: values.area.trim().length >= 2 ? undefined : "Enter the area you live in.",
    password:
      values.password.length >= LIMITS.passwordMin ? undefined : `Use at least ${LIMITS.passwordMin} characters.`,
  };
}

export function RegisterScreen({ next }: { next: string }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ name: "", email: "", phone: "", city: "", area: "", password: "" });
  const [catalog, setCatalog] = useState<MarketplaceCatalog>(DEFAULT_CATALOG);
  const [errors, setErrors] = useState<Errors<RegisterField>>({});
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void loadMarketplaceCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const cityOptions = [...new Set(catalog.places.map((place) => place.city))];
  const areaOptions = values.city
    ? areasForCity(values.city, catalog.places)
    : [...new Set(catalog.places.map((place) => place.area))];

  const set = (key: RegisterField, value: string) => {
    const nextValues = { ...values, [key]: value };
    setValues(nextValues);
    if (submitted) setErrors(validate(nextValues));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validate(values);
    setErrors(found);
    if (hasErrors(found)) {
      const first = (Object.keys(found) as RegisterField[]).find((key) => found[key]);
      if (first) event.currentTarget.querySelector<HTMLElement>(`#reg-${first}`)?.focus();
      return;
    }
    setPending(true);
    const result = await registerAccount(values);
    setPending(false);
    if (!result.ok) {
      setErrors({ [result.field ?? "email"]: result.error });
      return;
    }
    toast(`Welcome to BorrowHere, ${result.value.name.split(" ")[0]}! Check your inbox to verify your email.`);
    router.replace(next);
  };

  return (
    <div className="screen auth fade">
      <TitleBar title="Create account" fallback="/welcome" />
      <div className="auth-intro">
        <h2 style={{ fontSize: 26 }}>Join people sharing near you</h2>
        <p className="sub mt8">It takes a minute. People only see your name, area, rating and verification status.</p>
      </div>

      <form className="pad" onSubmit={onSubmit} noValidate>
        <Field id="reg-name" label="Your name" error={errors.name}>
          <input
            className="input"
            autoComplete="name"
            placeholder="e.g. Ananya Kulkarni"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            {...fieldA11y("reg-name", errors.name)}
          />
        </Field>
        <Field id="reg-email" label="Email" error={errors.email}>
          <input
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="name@example.com"
            value={values.email}
            onChange={(event) => set("email", event.target.value)}
            {...fieldA11y("reg-email", errors.email)}
          />
        </Field>
        <Field id="reg-phone" label="Mobile number" hint="for handover coordination" error={errors.phone}>
          <div className="prefix">
            <span className="rs" style={{ fontSize: 15 }}>
              +91
            </span>
            <input
              className="input"
              style={{ paddingLeft: 52 }}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98200 12345"
              maxLength={14}
              value={values.phone}
              onChange={(event) => set("phone", event.target.value)}
              {...fieldA11y("reg-phone", errors.phone)}
            />
          </div>
        </Field>
        <Field id="reg-city" label="Your city" error={errors.city}>
          <input
            className="input"
            list="reg-city-options"
            placeholder="e.g. Mumbai"
            value={values.city}
            onChange={(event) => {
              const city = event.target.value;
              const area = values.area && !areasForCity(city, catalog.places).includes(values.area) ? "" : values.area;
              const nextValues = { ...values, city, area };
              setValues(nextValues);
              if (submitted) setErrors(validate(nextValues));
            }}
            {...fieldA11y("reg-city", errors.city)}
          />
          <datalist id="reg-city-options">
            {cityOptions.map((city) => (
              <option key={city} value={city} />
            ))}
          </datalist>
        </Field>
        <Field
          id="reg-area"
          label="Your area"
          hint="you can type a new locality"
          error={errors.area}
          note={
            <p className="field-note">
              <Icon name="eye" size={12} /> We use only an approximate locality. Your exact address is never public.
            </p>
          }
        >
          <input
            className="input"
            list="reg-area-options"
            placeholder="e.g. Andheri West"
            value={values.area}
            onChange={(event) => set("area", event.target.value)}
            {...fieldA11y("reg-area", errors.area)}
          />
          <datalist id="reg-area-options">
            {areaOptions.map((area) => (
              <option key={area} value={area} />
            ))}
          </datalist>
        </Field>
        <Field
          id="reg-password"
          label="Password"
          hint={`at least ${LIMITS.passwordMin} characters`}
          error={errors.password}
        >
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => set("password", event.target.value)}
            {...fieldA11y("reg-password", errors.password)}
          />
        </Field>

        <button type="submit" className="btn btn-primary mt24" disabled={pending}>
          {pending ? "Creating account…" : "Create account"}
        </button>

        <div className="or">or</div>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            const result = await logInWithGoogle("/profile/edit");
            if (!result.ok) {
              toast(result.error);
              setPending(false);
            }
          }}
        >
          Continue with Google
        </button>

        <p className="tiny auth-foot">
          Already have an account?{" "}
          <Link className="link-btn" style={{ color: "var(--ink)" }} href={`/login?next=${encodeURIComponent(next)}`}>
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}
