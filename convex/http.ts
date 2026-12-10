import { httpRouter } from "convex/server";
import { borrowNotifications, overdueLoans, overdueReminders } from "./automation";

const http = httpRouter();

http.route({
  path: "/automation/overdue-loans",
  method: "POST",
  handler: overdueLoans,
});
http.route({
  path: "/automation/borrow-notifications",
  method: "POST",
  handler: borrowNotifications,
});
http.route({
  path: "/automation/overdue-reminders",
  method: "POST",
  handler: overdueReminders,
});

export default http;
