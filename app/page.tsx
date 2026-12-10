"use client";

import { SignInButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { api } from "../convex/_generated/api";

export default function Home() {
  const tools = useQuery(api.tools.publicAvailable, {});
  return (
    <>
      <header className="public-header">
        <span className="brand">LendLoop</span>
        <Unauthenticated>
          <SignInButton mode="redirect">
            <button type="button">Sign in to lend or borrow</button>
          </SignInButton>
        </Unauthenticated>
        <Authenticated><Link className="button-link" href="/dashboard">Open dashboard</Link></Authenticated>
        <AuthLoading><span className="muted">Checking sign-in…</span></AuthLoading>
      </header>
      <main className="page-shell">
        <section className="hero">
          <h1>LendLoop</h1>
          <p>Borrow what you need. Lend what you don&apos;t.</p>
        </section>
        <section aria-labelledby="available-tools">
          <h2 id="available-tools">Available tools</h2>
          {tools === undefined ? <p className="notice">Loading available tools…</p> : null}
          {tools?.length === 0 ? <p className="notice">No tools are available today.</p> : null}
          <div className="grid">
            {tools?.map((tool, index) => (
              <article className="card" key={`${tool.name}-${tool.category}-${index}`}>
                <h3>{tool.name}</h3>
                <p>{tool.category}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
