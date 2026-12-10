"use client";

import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

export default function MyRequestsPage() {
  const requests = useQuery(api.loans.mine, {});
  return (
    <>
      <h1>My requests</h1>
      {requests === undefined ? <p className="notice">Loading requests…</p> : null}
      {requests?.length === 0 ? <p className="notice">You have not requested a tool.</p> : null}
      <div className="grid">
        {requests?.map((request) => (
          <article className="card" key={request.loanId}>
            <h2>{request.toolName}</h2>
            <p>{request.startDate} through {request.endDate}</p>
            <p className="status">{request.status}</p>
          </article>
        ))}
      </div>
    </>
  );
}
