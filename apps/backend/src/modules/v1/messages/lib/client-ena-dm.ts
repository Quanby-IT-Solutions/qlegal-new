export type DmParticipantKind =
	| "ena"
	| "tech"
	| "client"
	| "enp"
	| "secretary"
	| "sales"
	| "accounting"
	| "other"

export const CLIENT_ENA_DM_FORBIDDEN_MESSAGE =
	"Direct messaging between clients and Electronic Notary Administrators is not available."

/** Clients may not DM ENA/admin. They may DM tech support (super_admin), sales and accounting. */
export function isClientEnaDmPair(a: DmParticipantKind, b: DmParticipantKind): boolean {
	return (a === "client" && b === "ena") || (a === "ena" && b === "client")
}
