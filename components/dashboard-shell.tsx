"use client";

import { UserButton } from "@clerk/nextjs";
import { AuthLoading, Authenticated, Unauthenticated, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { api } from "../convex/_generated/api";

function InitializedShell({ children }: { children: ReactNode }) {
  const ensureCurrent = useMutation(api.profiles.ensureCurrent);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    void ensureCurrent({})
      .then(() => {
        if (active) setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [ensureCurrent]);

  if (state === "loading") return <p className="notice">Preparing your LendLoop profile…</p>;
  if (state === "error") {
    return <p className="error">Could not initialize your profile. Check Clerk and Convex setup.</p>;
  }
  return <DashboardNavigation>{children}</DashboardNavigation>;
}

function DashboardNavigation({ children }: { children: ReactNode }) {
  const profile = useQuery(api.profiles.current, {});
  return (
    <>
      <header className="app-header">
        <Link className="brand" href="/dashboard">LendLoop</Link>
        <nav aria-label="Dashboard">
          <Link href="/dashboard">All tools</Link>
          <Link href="/dashboard/listings">My listings</Link>
          <Link href="/dashboard/requests">My requests</Link>
          <Link href="/dashboard/incoming">Incoming requests</Link>
          <Link href="/dashboard/notifications">Notifications</Link>
          {profile?.role === "admin" ? <Link href="/dashboard/admin">Admin</Link> : null}
        </nav>
        <UserButton />
      </header>
      <main className="page-shell">{children}</main>
    </>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AuthLoading><p className="notice">Checking authentication…</p></AuthLoading>
      <Unauthenticated>
        <main className="page-shell">
          <p className="error">Sign in to access the dashboard.</p>
          <Link className="button-link" href="/sign-in">Sign in to lend or borrow</Link>
        </main>
      </Unauthenticated>
      <Authenticated><InitializedShell>{children}</InitializedShell></Authenticated>
    </>
  );
}
