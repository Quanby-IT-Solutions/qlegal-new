import type { SecretaryCancelledAppointment } from "@repo/contracts"

type ReassignmentDisplay = {
	assigned: boolean
	enpName: string | null
	label: string
	badgeVariant: "default" | "secondary" | "outline"
}

export function secretaryReassignmentDisplay(
	row: Pick<SecretaryCancelledAppointment, "activeReassignmentProposal"> & {
		reassignmentClosedAt?: string | null
	}
): ReassignmentDisplay {
	if (row.reassignmentClosedAt) {
		return {
			assigned: true,
			enpName: null,
			label: "Cancelled completely",
			badgeVariant: "outline",
		}
	}

	const proposal = row.activeReassignmentProposal
	if (!proposal) {
		return {
			assigned: false,
			enpName: null,
			label: "Needs reassignment",
			badgeVariant: "outline",
		}
	}

	if (proposal.status === "pending") {
		return {
			assigned: true,
			enpName: proposal.proposedEnpName,
			label: "Waiting for client's approval",
			badgeVariant: "secondary",
		}
	}

	return {
		assigned: true,
		enpName: proposal.proposedEnpName,
		label: "Assigned",
		badgeVariant: "secondary",
	}
}
