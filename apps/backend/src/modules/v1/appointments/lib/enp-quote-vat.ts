import { eq } from "drizzle-orm"

import { appointments, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** True when the ENP is VAT-registered, so quotes they send now add VAT to the client total. */
export async function resolveEnpQuoteVatApplied(enpUserId: string): Promise<boolean> {
	const [row] = await db
		.select({ vatRegistrationType: enpProfiles.vatRegistrationType })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	return row?.vatRegistrationType === "vat"
}

/** VAT status captured on the appointment when its quote was sent. */
export async function resolveAppointmentQuoteVatApplied(appointmentId: string): Promise<boolean> {
	const [row] = await db
		.select({ quoteVatApplied: appointments.quoteVatApplied })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	return row?.quoteVatApplied ?? false
}
