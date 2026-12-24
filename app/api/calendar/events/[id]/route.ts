import { apiOk, handleApiError } from "@/lib/api";
import { deleteAgendaEvent } from "@/lib/calendar-sync";
import { isAppointmentStatus } from "@/app/lib/appointment-status";
import { setAppointmentStatus } from "@/lib/data/calendar";
import { ValidationError } from "@/lib/errors";
import { requirePermission, withPermission } from "@/lib/db";
import { parseUuid, readJsonObject } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { companyId } = await requirePermission("calendar:write");
    const id = parseUuid((await params).id, "id evento");
    await deleteAgendaEvent(companyId, id);
    return apiOk(null);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return apiOk(await withPermission("calendar:write", async (tx, { companyId }) => {
      const { appointmentStatus } = await readJsonObject(request);
      if (!isAppointmentStatus(appointmentStatus)) throw new ValidationError("Stato appuntamento non valido");
      return setAppointmentStatus(tx, companyId, parseUuid(id, "id evento"), appointmentStatus);
    }));
  } catch (err) {
    return handleApiError(err);
  }
}
