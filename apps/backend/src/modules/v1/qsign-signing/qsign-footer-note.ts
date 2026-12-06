import { eq } from "drizzle-orm"

import {
	DFA_SIGNUP_CHANNEL,
	JUANNOTARYO_SIGNUP_CHANNEL,
	PRC_SIGNUP_CHANNEL,
	type SignupChannel,
} from "@repo/auth/signup-channel"
import { appointments, users } from "@repo/db/schema"
import { DFA_FOOTER_NOTE, JUANNOTARIO_FOOTER_NOTE, PRC_FOOTER_NOTE } from "@repo/notarial-pdf"

import type { SigningTx } from "./qsign-signing.lock"

/** The footer note each partner front door's clients get. */
const FOOTER_NOTE_BY_CHANNEL: Record<SignupChannel, readonly string[]> = {
	[JUANNOTARYO_SIGNUP_CHANNEL]: JUANNOTARIO_FOOTER_NOTE,
	[PRC_SIGNUP_CHANNEL]: PRC_FOOTER_NOTE,
	[DFA_SIGNUP_CHANNEL]: DFA_FOOTER_NOTE,
}

/** The note for a stored `users.signup_channel` value, or undefined (untagged or unknown). */
export function footerNoteForSignupChannel(
	channel: string | null | undefined
): readonly string[] | undefined {
	if (!channel || !Object.prototype.hasOwnProperty.call(FOOTER_NOTE_BY_CHANNEL, channel))
		return undefined
	return FOOTER_NOTE_BY_CHANNEL[channel as SignupChannel]
}

/**
 * The small footer note a notarized package prints on its uploaded pages, or undefined for none.
 *
 * The note follows the CLIENT who requested the notarization (`appointments.client_user_id`),
 * not the ENP and not whoever happens to be signing: when that account registered through the
 * JuanNotario page (`users.signup_channel = 'juannotaryo'`, stamped by the server at sign-up),
 * every page before the certificate carries {@link JUANNOTARIO_FOOTER_NOTE}; when it registered
 * through the PRC Notaryo page (`'prc'`), {@link PRC_FOOTER_NOTE}; through the DFA Notaryo page
 * (`'dfa'`), {@link DFA_FOOTER_NOTE}. IEN and REN both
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
	return footerNoteForSignupChannel(row?.signupChannel)
}

/** The appointment a sealed project belongs to: its own link, else the meeting scope's. */
export function footerNoteAppointmentId(
	project: { appointmentId: string | null },
	scope: { kind: string; appointmentId?: string }
): string | null {
	if (project.appointmentId) return project.appointmentId
	return scope.kind !== "quicksign" && scope.appointmentId ? scope.appointmentId : null
}
