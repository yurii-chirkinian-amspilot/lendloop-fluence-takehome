"use client";

import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

const labels = {
  borrow_created: "Borrow request created",
  borrow_approved: "Borrow request approved",
  borrow_declined: "Borrow request declined",
  borrow_returned: "Tool returned",
  overdue_reminder: "Overdue reminder",
} as const;

export default function NotificationsPage() {
  const notifications = useQuery(api.notifications.mine, {});
  return (
    <>
      <h1>Notifications</h1>
      <p className="muted">Notifications appear here after the required automation workflows persist them.</p>
      {notifications === undefined ? <p className="notice">Loading notifications…</p> : null}
      {notifications?.length === 0 ? <p className="notice">No notifications yet.</p> : null}
      <div className="grid">
        {notifications?.map((notification) => (
          <article className="card" key={notification.notificationId}>
            <h2>{labels[notification.kind]}</h2>
            <p>{notification.toolName}</p>
            <p className="muted">{new Date(notification.createdAt).toLocaleString()}</p>
          </article>
        ))}
      </div>
    </>
  );
}
