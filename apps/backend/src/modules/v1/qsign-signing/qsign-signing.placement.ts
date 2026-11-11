import type { SigningFieldInput, SigningScope } from "@repo/contracts"
import { buildLayout, type PageSize } from "@repo/qsign-contracts/field-geometry"

type SignerRef = {
	id: string
	role: SigningFieldInput["role"]
	email: string | null
	userId: string | null
}

const PAGE_EDGE_EPSILON = 0.01

export function placementAccess(input: {
	userId: string
	email: string | null
	enpUserId: string
	signers: SignerRef[]
}): "ok" | "signer" | "forbidden" {
	if (input.userId === input.enpUserId) return "ok"
	if (input.signers.some(signer => signer.userId === input.userId)) return "signer"
	const email = input.email?.trim().toLowerCase()
	if (email && input.signers.some(signer => signer.email?.trim().toLowerCase() === email)) {
		return "signer"
	}
	return "forbidden"
}

export function signerBindingMessage(
	scope: SigningScope,
	field: SigningFieldInput,
	signers: SignerRef[]
): string | null {
	if (scope.kind === "quicksign") {
		if (!field.quicksignSignerId || field.signerUserId) {
			return "Each field must name one QuickSign signer."
		}
		const signer = signers.find(candidate => candidate.id === field.quicksignSignerId)
		if (!signer || signer.role !== field.role) {
			return "A field refers to a role with no signer on this document."
		}
		return null
	}
	if (!field.signerUserId || field.quicksignSignerId) {
		return "Each field must name one meeting signer."
	}
	const signer = signers.find(
		candidate => candidate.userId === field.signerUserId && candidate.role === field.role
	)
	if (!signer) return "A field refers to a role with no signer on this document."
	return null
}

/** Page boxes come from the PDF. The geometry helper carries the field onto that page. */
export function offPageMessage(fields: SigningFieldInput[], pages: PageSize[]): string | null {
	for (const field of fields) {
		const page = pages[field.page - 1]
		if (!page) return `A field is outside the page (page ${field.page}).`
		const layout = buildLayout({
			fields: [
				{
					type: field.type,
					label: field.label?.trim() || field.type,
					required: true,
					options: [],
					position: { x: field.x, y: field.y, pageNumber: field.page },
					size: { width: field.width, height: field.height },
					rotation: field.rotation,
					recipientId: "signer",
				},
			],
			recipients: [{ id: "signer", name: field.role }],
			pageSize: page,
		})
		const placed = layout.fields[0]
		if (!placed) return "A field refers to a role with no signer on this document."
		const right = placed.x + placed.width
		const top = placed.y + placed.height
		if (
			placed.pageNumber < 1 ||
			placed.pageNumber > pages.length ||
			placed.x < -PAGE_EDGE_EPSILON ||
			placed.y < -PAGE_EDGE_EPSILON ||
			right > page.width + PAGE_EDGE_EPSILON ||
			top > page.height + PAGE_EDGE_EPSILON
		) {
			return "A field is outside the page."
		}
	}
	return null
}
