export type DmParticipantKind = "ena" | "client" | "enp" | "other"

export const CLIENT_ENA_DM_FORBIDDEN_MESSAGE =
	"Direct messaging between clients and Electronic Notary Administrators is not available."

export function isClientEnaDmPair(a: DmParticipantKind, b: DmParticipantKind): boolean {
	return (a === "client" && b === "ena") || (a === "ena" && b === "client")
}
