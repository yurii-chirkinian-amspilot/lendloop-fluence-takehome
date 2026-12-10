"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";

type Listing = FunctionReturnType<typeof api.tools.mine>[number];
type Condition = Listing["condition"];
const conditions: Condition[] = ["excellent", "good", "fair", "worn"];

function ListingForm({ listing }: { listing?: Listing }) {
  const create = useMutation(api.tools.create);
  const edit = useMutation(api.tools.edit);
  const [name, setName] = useState(listing?.name ?? "");
  const [category, setCategory] = useState(listing?.category ?? "");
  const [condition, setCondition] = useState<Condition>(listing?.condition ?? "good");
  const [description, setDescription] = useState(listing?.description ?? "");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    try {
      const input = { name, category, condition, description };
      if (listing) await edit({ toolId: listing.toolId, ...input });
      else {
        await create(input);
        setName("");
        setCategory("");
        setDescription("");
      }
      setMessage(listing ? "Listing updated." : "Listing created.");
    } catch {
      setMessage("Listing rejected. Check each field and your ownership.");
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>Name
        <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>Category
        <input required maxLength={40} value={category} onChange={(event) => setCategory(event.target.value)} />
      </label>
      <label>Condition
        <select value={condition} onChange={(event) => setCondition(event.target.value as Condition)}>
          {conditions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label>Description
        <textarea required maxLength={280} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      <button type="submit">{listing ? "Save changes" : "Create listing"}</button>
      {message ? <p className={message.includes("rejected") ? "error" : "success"}>{message}</p> : null}
    </form>
  );
}

function ExistingListing({ listing }: { listing: Listing }) {
  const remove = useMutation(api.tools.removeOwn);
  const [message, setMessage] = useState("");
  async function deleteListing() {
    setMessage("");
    try {
      await remove({ toolId: listing.toolId });
      setMessage("Listing removed.");
    } catch {
      setMessage("Listing could not be removed.");
    }
  }
  return (
    <article className="card stack">
      <h2>{listing.name}</h2>
      <p>{listing.available ? "Available" : "Unavailable"}</p>
      <ListingForm listing={listing} />
      <button className="danger" type="button" onClick={deleteListing}>Delete listing</button>
      {message ? <p className={message.includes("could not") ? "error" : "success"}>{message}</p> : null}
    </article>
  );
}

export default function MyListingsPage() {
  const listings = useQuery(api.tools.mine, {});
  return (
    <>
      <h1>My listings</h1>
      <section className="card stack">
        <h2>Create a listing</h2>
        <ListingForm />
      </section>
      <h2>Active listings</h2>
      {listings === undefined ? <p className="notice">Loading listings…</p> : null}
      {listings?.length === 0 ? <p className="notice">You have no active listings.</p> : null}
      <div className="grid">{listings?.map((listing) => <ExistingListing key={listing.toolId} listing={listing} />)}</div>
    </>
  );
}
