import type { CreateEnterpriseApplicationInput } from "@repo/contracts"

export const ENTERPRISE_WIZARD_DRAFT_KEY = "qlegal-enterprise-application-draft:v1"

export type EnterpriseWizardDraft = Omit<
	Partial<FormValuesCompatible>,
	"signatureDataUrl" | "acceptedTerms" | "documentStagingIds"
> & {
	stepIndex?: number
	documentStagingIds?: Partial<FormValuesCompatible["documentStagingIds"]>
	documentFileNames?: Partial<
		Record<keyof FormValuesCompatible["documentStagingIds"], string>
	>
}

/** Loose form shape for draft persistence (acceptedTerms is boolean while drafting). */
type FormValuesCompatible = Omit<CreateEnterpriseApplicationInput, "acceptedTerms"> & {
	acceptedTerms?: boolean
	signatureDataUrl?: string
}

export function loadEnterpriseWizardDraft(): EnterpriseWizardDraft | null {
	if (typeof window === "undefined") return null
	try {
		const raw = sessionStorage.getItem(ENTERPRISE_WIZARD_DRAFT_KEY)
		if (!raw) return null
		return JSON.parse(raw) as EnterpriseWizardDraft
	} catch {
		return null
	}
}

export function saveEnterpriseWizardDraft(draft: EnterpriseWizardDraft): void {
	if (typeof window === "undefined") return
	try {
		sessionStorage.setItem(ENTERPRISE_WIZARD_DRAFT_KEY, JSON.stringify(draft))
	} catch {
		/* ignore quota */
	}
}

export function clearEnterpriseWizardDraft(): void {
	if (typeof window === "undefined") return
	try {
		sessionStorage.removeItem(ENTERPRISE_WIZARD_DRAFT_KEY)
	} catch {
		/* ignore */
	}
}
