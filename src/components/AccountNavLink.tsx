"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { getDashboardPath } from "@/lib/dashboard-route";

type AccountNavLinkProps = {
  className: string;
  signInContent?: ReactNode;
};

export default function AccountNavLink({
  className,
  signInContent = "Sign in",
}: AccountNavLinkProps) {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <span
        aria-hidden="true"
        className={`${className} pointer-events-none opacity-0`}
      >
        {signInContent}
      </span>
    );
  }

  if (!session) {
    return (
      <Link href="/login" className={className}>
        {signInContent}
      </Link>
    );
  }

  return (
    <Link href={getDashboardPath(session.user.role)} className={className}>
      Dashboard
    </Link>
  );
}
