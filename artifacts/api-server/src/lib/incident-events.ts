import { EventEmitter } from "node:events";

export type NewIncidentEvent = {
  id: number;
  branch: string;
  tableNumber: string | null;
  scoreProduct: number;
  scoreService: number;
  submittedAt: string;
};

// In-process event bus: submissions publish, the SSE route forwards to staff dashboards.
export const incidentEvents = new EventEmitter();
incidentEvents.setMaxListeners(0);
