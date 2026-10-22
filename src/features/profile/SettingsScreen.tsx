"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { SwitchRow } from "@/components/forms/Switch";
import { LocationButton } from "@/components/layout/LocationButton";
import { TitleBar } from "@/components/layout/TopBars";
import { Icon } from "@/components/ui/Icon";
import { ConfirmSheet, Sheet } from "@/components/ui/Sheet";
import { logOut, resetDeviceData, setNotificationPref } from "@/lib/store/actions";
import { useAppState } from "@/lib/store/store";
import { DEFAULT_NOTIFICATION_PREFS } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";

export function SettingsScreen() {
  const header = <TitleBar title="Settings" fallback="/profile" />;
  return (
    <RequireAuth
      header={header}
      title="Log in to change settings"
      body="Manage your profile, location and notifications."
    >
      {(account) => <Settings accountId={account.id} header={header} />}
    </RequireAuth>
  );
}

function Settings({ accountId, header }: { accountId: string; header: React.ReactNode }) {
  const router = useRouter();
  const state = useAppState();
  const prefs = state.notificationPrefs[accountId] ?? DEFAULT_NOTIFICATION_PREFS;
  const [notifOpen, setNotifOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | "logout" | "reset">(null);

  return (
    <div className="screen narrow fade">
      {header}
      <div className="pad">
        <div className="menu">
          <Link href="/profile/edit">
            <Icon name="user" size={19} /> Edit profile
            <span className="arw">
              <Icon name="chev" size={16} />
            </span>
          </Link>
          <LocationButton variant="menu" />
          <Link href="/profile/verification">
            <Icon name="shield" size={19} /> Verification
            <span className="arw">
              <Icon name="chev" size={16} />
            </span>
          </Link>
          <button type="button" onClick={() => setNotifOpen(true)} aria-haspopup="dialog">
            <Icon name="bell" size={19} /> Notifications
            <span className="arw">
              {prefs.requests || prefs.messages ? "On" : "Off"} <Icon name="chev" size={16} />
            </span>
          </button>
        </div>

        <div className="safety mt20">
          <div className="strong" style={{ fontSize: 13 }}>
            Your BorrowHere data is synced securely
          </div>
          <p className="tiny mt8">
            Listings, requests, saved items and messages are stored in your account. Payments and identity-document
            verification are intentionally not enabled yet.
          </p>
        </div>

        <div className="btn-stack mt20">
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm("logout")}>
            <Icon name="logout" size={18} /> Log out
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirm("reset")}>
            Reset data on this device
          </button>
        </div>
      </div>

      <Sheet open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
        <SwitchRow
          label="Request updates"
          description="New requests for your things, and replies to yours."
          checked={prefs.requests}
          onChange={(v) => setNotificationPref("requests", v)}
        />
        <SwitchRow
          label="Messages"
          description="When someone sends you a message."
          checked={prefs.messages}
          onChange={(v) => setNotificationPref("messages", v)}
        />
      </Sheet>

      <ConfirmSheet
        open={confirm !== null}
        title={confirm === "logout" ? "Log out?" : "Reset data on this device?"}
        body={
          confirm === "logout"
            ? "Your listings, requests and chats stay safely linked to your account."
            : "This clears BorrowHere preferences and unfinished drafts stored in this browser. Your account data stays on the server."
        }
        confirmLabel={confirm === "logout" ? "Log out" : "Reset data"}
        danger={confirm === "reset"}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const choice = confirm;
          setConfirm(null);
          if (choice === "logout") {
            void logOut()
              .then(() => {
                toast("Logged out");
                router.replace("/");
              })
              .catch(() => toast("Could not log out. Please try again."));
          } else {
            resetDeviceData();
            toast("Device preferences cleared");
            router.replace("/welcome");
          }
        }}
      />
    </div>
  );
}
