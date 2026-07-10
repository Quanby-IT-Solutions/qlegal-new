import { and, eq, or } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

/** Appointments that count as notarized for the ENP dashboard document-type chart. */
export function completedAppointmentForOverviewWhere() {
	return or(
		eq(appointments.status, "ended"),
		and(
			eq(appointments.kind, "quicksign"),
			eq(appointments.sessionMode, "in_person"),
			eq(appointments.enbSigningStatus, "completed")
		)
	)!
}
