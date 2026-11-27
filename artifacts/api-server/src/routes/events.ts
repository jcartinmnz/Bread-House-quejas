import { Router, type IRouter } from "express";
import { incidentEvents, type NewIncidentEvent } from "../lib/incident-events";

const router: IRouter = Router();

// Server-Sent Events stream: pushes each new incident to the staff dashboard instantly.
router.get("/events/incidents", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");

  const onIncident = (evt: NewIncidentEvent) => {
    res.write(`event: incident\ndata: ${JSON.stringify(evt)}\n\n`);
  };
  incidentEvents.on("incident", onIncident);

  // Heartbeat keeps proxies from closing an idle connection.
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 20000);

  req.on("close", () => {
    clearInterval(heartbeat);
    incidentEvents.off("incident", onIncident);
  });
});

export default router;
