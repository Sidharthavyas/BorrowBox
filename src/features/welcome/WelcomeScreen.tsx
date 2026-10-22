"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Logo";
import { completeOnboarding } from "@/lib/store/actions";

export function WelcomeScreen({ handClassName }: { handClassName: string }) {
  const router = useRouter();

  const skip = () => {
    completeOnboarding();
    router.replace("/");
  };

  return (
    <div className={`welcome fade ${handClassName}`}>
      <div className="welcome-top">
        <button type="button" className="text-btn" onClick={skip}>
          Skip
        </button>
      </div>
      <div className="welcome-brand">
        <h1 className="visually-hidden">BorrowHere</h1>
        <Wordmark className="wordmark mark" />
        <p className="welcome-tagline">Need it. Don&rsquo;t buy it. Borrow it.</p>
      </div>
      <h2 className="welcome-title">Find useful things to borrow from people nearby.</h2>
      <p className="sub mt8">Someone nearby has what you need. Save money, share more, waste less.</p>

      <div className="hero-wrap mt16">
        <HeroIllustration />
        <div className="hand hero-note" aria-hidden="true">
          use
          <br />
          share
          <br />
          repeat
        </div>
      </div>

      <ul className="benefits">
        <li className="benefit">
          <Icon name="pin" size={26} />
          <span>Local &amp; nearby</span>
        </li>
        <li className="benefit">
          <Icon name="users" size={26} />
          <span>Real people</span>
        </li>
        <li className="benefit">
          <Icon name="recycle" size={26} />
          <span>Reduce waste</span>
        </li>
      </ul>

      <div className="welcome-spacer" />
      <div className="welcome-cta">
        <Link href="/register" className="btn btn-primary mt24">
          Get started <Icon name="arrow" size={19} />
        </Link>
        <p className="tiny center mt12">
          Already have an account?{" "}
          <Link href="/login" className="link-btn" style={{ color: "var(--ink)" }}>
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}

function HeroIllustration() {
  const hand = {
    fontFamily: "var(--font-caveat), cursive",
    fontSize: 21,
    fontWeight: 700,
    fill: "#171816",
    stroke: "none",
  } as const;
  return (
    <svg
      viewBox="0 0 320 250"
      fill="none"
      stroke="var(--ink)"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="A lime box filled with a tripod, headphones, books and a calculator"
    >
      <g strokeWidth={3}>
        <rect x="42" y="72" width="34" height="74" rx="14" fill="#E3E4DA" />
        <rect x="50" y="58" width="18" height="16" rx="4" fill="var(--lime)" />
        <path d="M112 40v56M112 96 92 136M112 96l20 40" />
        <rect x="100" y="28" width="24" height="14" rx="4" fill="#fff" />
        <path d="M196 92V74a30 30 0 0 1 60 0v18" />
        <rect x="188" y="88" width="18" height="30" rx="9" fill="#fff" />
        <rect x="246" y="88" width="18" height="30" rx="9" fill="#fff" />
        <rect x="140" y="106" width="60" height="14" rx="3" fill="#fff" />
        <rect x="146" y="92" width="52" height="14" rx="3" fill="#fff" />
        <rect x="138" y="78" width="58" height="14" rx="3" fill="#fff" />
        <rect x="212" y="98" width="42" height="52" rx="7" fill="#fff" />
        <rect x="220" y="106" width="26" height="12" rx="3" fill="var(--lime)" />
        <path d="M222 128h8M234 128h8M222 140h8M234 140h8" />
      </g>
      <path d="M52 132h216l-14 96a10 10 0 0 1-10 9H76a10 10 0 0 1-10-9z" fill="var(--lime)" />
      <path d="M52 132h216" />
      <text x="82" y="168" style={hand}>
        Different people
      </text>
      <text x="82" y="194" style={hand}>
        Useful things
      </text>
      <text x="82" y="220" style={hand}>
        Brighter days
      </text>
      <circle cx="232" cy="196" r="17" fill="none" />
      <path d="M226 192v2M238 192v2M225 202a9 9 0 0 0 14 0" />
      <g stroke="var(--lime)">
        <path d="M288 108l14-8M292 130h16M30 118l-12-6M34 96l-8-12" />
      </g>
    </svg>
  );
}
