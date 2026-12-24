export const appointmentStates = {
  confirmed: { label: "Confermato", color: "#3877c9" },
  pending: { label: "Da confermare", color: "#ce7909" },
  paid: { label: "Saldato", color: "#128160" },
};

export type AppointmentStatus = keyof typeof appointmentStates;

export function isAppointmentStatus(value: unknown): value is AppointmentStatus {
  return typeof value === "string" && Object.hasOwn(appointmentStates, value);
}

export function statusOf(event: { appointmentStatus?: AppointmentStatus }) {
  return appointmentStates[event.appointmentStatus ?? "pending"];
}
