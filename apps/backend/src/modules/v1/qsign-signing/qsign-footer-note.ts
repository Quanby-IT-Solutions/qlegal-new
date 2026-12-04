import { eq } from "drizzle-orm"

import { JUANNOTARYO_SIGNUP_CHANNEL } from "@repo/auth/signup-channel"
import { appointments, users } from "@repo/db/schema"
import { JUANNOTARIO_FOOTER_NOTE } from "@repo/notarial-pdf"

import type { SigningTx } from "./qsign-signing.lock"

/**
 * The small footer note a notarized package prints on its uploaded pages, or undefined for none.
 *
 * The note follows the CLIENT who requested the notarization (`appointments.client_user_id`),
 * not the ENP and not whoever happens to be signing: when that account registered through the
 * JuanNotario page (`users.signup_channel = 'juannotaryo'`, stamped by the server at sign-up),
 * every page before the certificate carries {@link JUANNOTARIO_FOOTER_NOTE}. IEN and REN both
 * book through an appointment, so both are covered. A QuickSign project with no appointment has
 * no requesting client, so it prints nothing; so does every untagged client.
 */
export async function notarizedFooterNoteFor(
	executor: Pick<SigningTx, "select">,
	appointmentId: string | null | undefined
): Promise<readonly string[] | undefined> {
	const id = appointmentId?.trim()
	if (!id) return undefined
	const [row] = await executor
		.select({ signupChannel: users.signupChannel })
		.from(appointments)
		.innerJoin(users, eq(users.id, appointments.clientUserId))
		.where(eq(appointments.id, id))
		.limit(1)
	return row?.signupChannel === JUANNOTARYO_SIGNUP_CHANNEL ? JUANNOTARIO_FOOTER_NOTE : undefined
}

/** The appointment a sealed project belongs to: its own link, else the meeting scope's. */
export function footerNoteAppointmentId(
	project: { appointmentId: string | null },
	scope: { kind: string; appointmentId?: string }
): string | null {
	if (project.appointmentId) return project.appointmentId
	return scope.kind !== "quicksign" && scope.appointmentId ? scope.appointmentId : null
}
