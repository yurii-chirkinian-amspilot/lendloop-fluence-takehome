"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";

export default function AdminPage() {
  const profile = useQuery(api.profiles.current, {});
  const isAdmin = profile?.role === "admin";
  const loans = useQuery(api.loans.listAll, isAdmin ? {} : "skip");
  const tools = useQuery(api.tools.catalog, isAdmin ? {} : "skip");
  const remove = useMutation(api.tools.removeAny);
  const trust = useMutation(api.profiles.markTrustedLender);
  const [message, setMessage] = useState("");

  async function removeTool(toolId: NonNullable<typeof tools>[number]["toolId"]) {
    setMessage("");
    try {
      await remove({ toolId });
      setMessage("Listing removed.");
    } catch {
      setMessage("Admin action rejected.");
    }
  }

  async function markTrusted(toolId: NonNullable<typeof tools>[number]["toolId"]) {
    setMessage("");
    try {
      await trust({ toolId });
      setMessage("Lender marked trusted.");
    } catch {
      setMessage("Admin action rejected.");
    }
  }

  if (profile === undefined) return <p className="notice">Loading admin access…</p>;
  if (!isAdmin) return <p className="error">Administrator access is required.</p>;

  return (
    <>
      <h1>Admin</h1>
      {message ? <p className={message.includes("rejected") ? "error" : "success"}>{message}</p> : null}
      <h2>Active listings</h2>
      <div className="grid">
        {tools?.map((tool) => (
          <article className="card stack" key={tool.toolId}>
            <h3>{tool.name}</h3>
            <p>{tool.category}</p>
            <div className="actions">
              <button className="danger" type="button" onClick={() => void removeTool(tool.toolId)}>Remove listing</button>
              {!tool.trustedLender ? <button type="button" onClick={() => void markTrusted(tool.toolId)}>Mark Trusted Lender</button> : <span className="success">Trusted Lender</span>}
            </div>
          </article>
        ))}
      </div>
      <h2>All loans</h2>
      {loans?.length === 0 ? <p className="notice">No loans yet.</p> : null}
      <div className="grid">
        {loans?.map((loan) => (
          <article className="card" key={loan.loanId}>
            <h3>{loan.toolName}</h3>
            <p>{loan.startDate} through {loan.endDate}</p>
            <p className="status">{loan.status}</p>
          </article>
        ))}
      </div>
    </>
  );
}
