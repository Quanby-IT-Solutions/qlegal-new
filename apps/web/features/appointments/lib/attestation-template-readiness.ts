import type {
	AttestationPrincipalCapacity,
	AttestationSignerCount,
	IenAttestationRole,
	NotarialAttestationActType,
	NotarialAttestationSessionMode,
	NotarialAttestationSigningMode,
} from "@repo/contracts"

export const ATTESTATION_ACT_SETUP_LABELS: Record<NotarialAttestationActType, string> = {
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath_affirmation: "Oath / affirmation",
	signature_witnessing: "Signature witnessing",
	copy_certification: "Certified true copy",
	inspection_request: "Inspection request",
	reproduction_request: "Reproduction request",
}

export const ATTESTATION_ROLE_SETUP_LABELS: Record<IenAttestationRole, string> = {
	enp: "ENP",
	principal: "Principal",
	witness: "Witness",
}

export type AttestationTemplateKey = {
	notarizationType: NotarialAttestationActType
	role: IenAttestationRole
	sessionMode: NotarialAttestationSessionMode
	signingMode: NotarialAttestationSigningMode
	signerCount: AttestationSignerCount
	principalCapacity: AttestationPrincipalCapacity
}

export type AttestationTemplateRow = AttestationTemplateKey & {
	content: string
	systemDefaultContent?: string | null
	defaultContent?: string
	customized?: boolean
	isCustom?: boolean
}

export type AttestationTemplateMissingItem = AttestationTemplateKey & {
	label: string
}

export type AttestationTemplateReadiness = {
	ready: boolean
	missing: AttestationTemplateMissingItem[]
	resolvedTexts?: Array<AttestationTemplateKey & { content: string }>
}

export type ListAttestationTemplatesResponse = {
	templates: AttestationTemplateRow[]
}

export type AttestationTemplateReadinessQueryInput = {
	appointmentId?: string | null
	documentFileId?: string | null
	selected?: AttestationTemplateKey[]
}

export function attestationTemplateDefaultContent(row: AttestationTemplateRow | undefined): string {
	return row?.systemDefaultContent?.trim() || row?.defaultContent?.trim() || ""
}

export function attestationTemplateMatches(
	row: AttestationTemplateKey,
	key: AttestationTemplateKey
): boolean {
	return (
		row.notarizationType === key.notarizationType &&
		row.role === key.role &&
		row.sessionMode === key.sessionMode &&
		row.signingMode === key.signingMode &&
		row.signerCount === key.signerCount &&
		row.principalCapacity === key.principalCapacity
	)
}

export function isAttestationActReady(
	readiness: AttestationTemplateReadiness | undefined,
	notarizationType: NotarialAttestationActType
): boolean {
	if (!readiness) return false
	if (readiness.ready) return true
	return !readiness.missing.some(item => item.notarizationType === notarizationType)
}

export function findAttestationTemplate(
	templates: AttestationTemplateRow[] | undefined,
	key: AttestationTemplateKey
): AttestationTemplateRow | undefined {
	return templates?.find(row => attestationTemplateMatches(row, key))
}

export function findResolvedAttestationText(
	readiness: AttestationTemplateReadiness | undefined,
	key: Pick<AttestationTemplateKey, "notarizationType" | "role"> &
		Partial<Pick<AttestationTemplateKey, "sessionMode" | "signingMode">>
): string | undefined {
	const rows = readiness?.resolvedTexts ?? []
	const exact = rows.find(row => {
		if (row.notarizationType !== key.notarizationType || row.role !== key.role) return false
		if (key.sessionMode && row.sessionMode !== key.sessionMode) return false
		if (key.signingMode && row.signingMode !== key.signingMode) return false
		return true
	})
	return exact?.content.trim() || undefined
}

export function resolveIenAttestationPromptText(args: {
	recordedAcknowledgmentText?: string | null
	resolvedAttestationText?: string | null
	fallbackText: string
}): string {
	const recorded = args.recordedAcknowledgmentText?.trim()
	if (recorded) return recorded
	const resolved = args.resolvedAttestationText?.trim()
	if (resolved) return resolved
	return args.fallbackText
}
