"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { showRequestForm } from "./request-visibility";

type CatalogTool = FunctionReturnType<typeof api.tools.catalog>[number];

function RequestForm({ tool }: { tool: CatalogTool }) {
  const request = useMutation(api.loans.request);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [message, setMessage] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    try {
      await request({ toolId: tool.toolId, startDate, endDate });
      setMessage("Request created.");
      setStartDate("");
      setEndDate("");
    } catch {
      setMessage("Request rejected. Check the dates and current availability.");
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>Start date
        <input required min={today} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </label>
      <label>End date
        <input required min={startDate || today} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
      </label>
      <button type="submit">Request to borrow</button>
      {message ? <p className={message === "Request created." ? "success" : "error"}>{message}</p> : null}
    </form>
  );
}

export default function AllToolsPage() {
  const tools = useQuery(api.tools.catalog, {});
  const [category, setCategory] = useState("all");
  const categories = useMemo(
    () => Array.from(new Set(tools?.map((tool) => tool.category) ?? [])).sort(),
    [tools],
  );
  const visible = tools?.filter((tool) => category === "all" || tool.category === category);

  return (
    <>
      <h1>All tools</h1>
      <label className="filter">Filter by category
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">All categories</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      {tools === undefined ? <p className="notice">Loading tools…</p> : null}
      {visible?.length === 0 ? <p className="notice">No tools match this category.</p> : null}
      <div className="grid">
        {visible?.map((tool) => (
          <article className="card stack" key={tool.toolId}>
            <div>
              <h2>{tool.name}</h2>
              <p>{tool.category} · {tool.condition}</p>
              <p>{tool.description}</p>
              <p className="status">{tool.available ? "available" : "unavailable"}</p>
              {tool.isOwner ? <p className="muted">Your listing</p> : null}
              {tool.trustedLender ? <p className="success">Trusted Lender</p> : null}
            </div>
            {showRequestForm(tool) ? <RequestForm tool={tool} /> : null}
          </article>
        ))}
      </div>
    </>
  );
}
