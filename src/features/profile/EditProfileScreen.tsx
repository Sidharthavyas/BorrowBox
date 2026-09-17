"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { Field, fieldA11y } from "@/components/forms/Field";
import { TitleBar } from "@/components/layout/TopBars";
import { Icon } from "@/components/ui/Icon";
import { AREAS } from "@/lib/data/places";
import { updateProfile } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import type { Account } from "@/lib/types";
import { LIMITS, validatePersonName } from "@/lib/validation";

export function EditProfileScreen() {
  const header = <TitleBar title="Edit profile" fallback="/profile/settings" />;
  return (
    <RequireAuth header={header} title="Log in to edit your profile" body="Update how you appear to people nearby.">
      {(account) => <EditForm account={account} header={header} />}
    </RequireAuth>
  );
}

function EditForm({ account, header }: { account: Account; header: React.ReactNode }) {
  const router = useRouter();
  const [name, setName] = useState(account.name);
  const [area, setArea] = useState(AREAS.includes(account.area) ? account.area : AREAS[0]);
  const [bio, setBio] = useState(account.bio);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  const nameError = submitted ? validatePersonName(name) : undefined;
  const bioError = bio.length > LIMITS.bioMax ? `Keep it under ${LIMITS.bioMax} characters.` : undefined;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (validatePersonName(name) || bioError) return;
    setPending(true);
    const result = await updateProfile({ name, area, bio });
    setPending(false);
    if (!result.ok) return toast(result.error);
    toast("Profile saved");
    router.push("/profile");
  };

  return (
    <div className="screen narrow fade">
      {header}
      <form className="pad" onSubmit={onSubmit} noValidate>
        <Field
          id="p-name"
          label="Name shown to others"
          error={nameError}
          className="field"
          note={<p className="field-note">Use your first name and last initial, like “Nidhi S.”</p>}
        >
          <input
            className="input"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            {...fieldA11y("p-name", nameError)}
          />
        </Field>
        <Field
          id="p-area"
          label="Area"
          note={
            <p className="field-note">
              <Icon name="eye" size={12} /> Only your area is shown, never your address.
            </p>
          }
        >
          <select id="p-area" className="input" value={area} onChange={(e) => setArea(e.target.value)}>
            {AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
        <Field
          id="p-bio"
          label="About you"
          hint="(optional)"
          error={bioError}
          note={
            <p className="counter">
              {bio.length}/{LIMITS.bioMax}
            </p>
          }
        >
          <input
            className="input"
            placeholder="e.g. Student · Photography"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            {...fieldA11y("p-bio", bioError)}
          />
        </Field>
        <p className="tiny mt16">
          Email {account.email} · Mobile ending {account.phone.slice(-4)} — only visible to you.
        </p>
        <button type="submit" className="btn btn-primary mt24" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </button>
      </form>
    </div>
  );
}
