import { ORPCError } from "@orpc/server"

export type MeetingDocumentLinkActor = "enp" | "client"

interface MeetingDocumentLinkRow {
	enpUserId: string
	clientUserId: string | null
	status: string
	appointmentPurpose?: string | null
}

/**
 * Who may link a document into a live session (PAL-76, CON-BE-3).
 *
 * The ENP may always link, while the meeting is in session. The booking client may link
 * only on a CONSULTATION that is in session (a consultation is a lawyer reading the
 * client's document with them; the decision is recorded in
 * docs/integrations/con-10-consultation-mutual-upload.md). Anyone else, including guests,
 * secretaries and the client of a notarisation, is refused.
 */
export function resolveMeetingDocumentLinkActor(
	row: MeetingDocumentLinkRow,
	userId: string
): MeetingDocumentLinkActor {
	const isEnp = row.enpUserId === userId
	const isConsultationClient =
		!isEnp &&
		row.clientUserId === userId &&
		(row.appointmentPurpose ?? "notarization") === "consultation"

	// Authorize by appointment ownership first: session role can be stale ("none") on oRPC.
	if (!isEnp && !isConsultationClient) {
		throw new ORPCError("FORBIDDEN", {
			message:
				"Only the ENP for this appointment, or the client on a consultation, may upload session documents",
		})
	}
	if (row.status !== "in_session") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Documents can only be uploaded while the meeting is in session",
		})
	}
	return isEnp ? "enp" : "client"
}
