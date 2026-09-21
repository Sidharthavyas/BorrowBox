"use client";

import { useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { VerificationList } from "@/components/listings/VerificationList";
import { TitleBar } from "@/components/layout/TopBars";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";

export function VerificationScreen() {
  const [sending, setSending] = useState(false);
  const header = <TitleBar title="Verification" fallback="/profile/settings" />;
  return (
    <RequireAuth
      header={header}
      title="Log in to see your verification"
      body="Verification helps members know who they are sharing with."
    >
      {(account) => (
        <div className="screen narrow fade">
          {header}
          <div className="pad">
            <p className="sub">
              Only verification ticks are public. Contact details and verification material stay private.
            </p>
            <div className="mt16">
              <VerificationList verification={account.verification} />
            </div>
            <div className="safety mt20">
              <div className="strong" style={{ fontSize: 13 }}>
                Email verification is live
              </div>
              <p className="tiny mt8">
                {account.verification.email
                  ? "Your email is verified. Phone OTP and student ID verification are intentionally reserved for a later trust/compliance phase."
                  : "Verify your email before creating listings, borrowing, messaging or reviewing. Phone OTP and student ID verification are intentionally deferred."}
              </p>
              {!account.verification.email ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm mt12"
                  disabled={sending}
                  onClick={async () => {
                    setSending(true);
                    const result = await authClient.sendVerificationEmail({
                      email: account.email,
                      callbackURL: "/profile/verification",
                    });
                    setSending(false);
                    toast(
                      result.error
                        ? result.error.message || "Could not send verification email."
                        : "Verification email sent",
                    );
                  }}
                >
                  {sending ? "Sending…" : "Send verification email"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </RequireAuth>
  );
}
