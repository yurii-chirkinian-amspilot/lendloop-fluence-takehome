"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";

type Incoming = FunctionReturnType<typeof api.loans.incoming>[number];

function IncomingRequest({ request }: { request: Incoming }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const [message, setMessage] = useState("");

  async function act(action: "approve" | "decline" | "return") {
    setMessage("");
    try {
      if (action === "approve") await approve({ loanId: request.loanId });
      if (action === "decline") await decline({ loanId: request.loanId });
      if (action === "return") await markReturned({ loanId: request.loanId });
      setMessage(`Request ${action === "return" ? "returned" : `${action}d`}.`);
    } catch {
      setMessage("Action rejected because ownership, state, or availability changed.");
    }
  }

  return (
    <article className="card stack">
      <div>
        <h2>{request.toolName}</h2>
        <p>{request.startDate} through {request.endDate}</p>
        <p className="status">{request.status}</p>
      </div>
      <div className="actions">
        {request.status === "pending" ? (
          <>
            <button type="button" onClick={() => void act("approve")}>Approve</button>
            <button className="secondary" type="button" onClick={() => void act("decline")}>Decline</button>
          </>
        ) : null}
        {request.status === "approved" ? (
          <button type="button" onClick={() => void act("return")}>Mark returned</button>
        ) : null}
      </div>
      {message ? <p className={message.includes("rejected") ? "error" : "success"}>{message}</p> : null}
    </article>
  );
}

export default function IncomingRequestsPage() {
  const requests = useQuery(api.loans.incoming, {});
  return (
    <>
      <h1>Incoming requests</h1>
      {requests === undefined ? <p className="notice">Loading incoming requests…</p> : null}
      {requests?.length === 0 ? <p className="notice">No incoming requests.</p> : null}
      <div className="grid">{requests?.map((request) => <IncomingRequest key={request.loanId} request={request} />)}</div>
    </>
  );
}
