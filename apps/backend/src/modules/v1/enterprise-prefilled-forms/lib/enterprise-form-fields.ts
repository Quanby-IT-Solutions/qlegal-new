/**
 * Server authority for sales-prepared enterprise form fields. Sales (with
 * super-admin oversight) may choose only configurable business fields; all
 * customer-editability decisions are persisted from this registry.
 */
export const ENTERPRISE_FORM_FIELD_KEYS = [
	"registeredCorporateName",
	"tradeDbaName",
	"secDtiRegistrationNumber",
	"tin",
	"taxRegistrationType",
	"registeredHeadOfficeAddress",
	"primaryCorporateWebsite",
	"whitelistedEmailDomains",
	"signatoryFullName",
	"signatoryCorporateTitle",
	"signatoryEmail",
	"signatoryPhone",
	"signatoryIdTypeAndNumber",
	"adminFullName",
	"adminCorporateTitle",
	"adminEmail",
	"adminPhone",
	"primaryObjective",
	"estimatedMonthlyVolume",
	"deploymentMethods",
	"inHouseLegalTeamStatus",
	"trainingScheduleOption",
	"standardSlotTuesday",
	"standardSlotThursday",
	"standardSlotSaturday",
	"customSchedule1",
	"customSchedule2",
	"customSchedule3",
	"approximateAttendees",
] as const

export type EnterpriseFormFieldKey = (typeof ENTERPRISE_FORM_FIELD_KEYS)[number]

/** Identity comes from authorized-signatory documentation, never the customer link. */
export const LOCKED_CUSTOMER_FIELD_KEYS = [
	"signatoryFullName",
] as const satisfies readonly EnterpriseFormFieldKey[]

/** Compliance values are supplied or derived only during final conversion. */
export const SERVER_MANAGED_FIELD_KEYS = [
	"signatureDataUrl",
	"acceptedTerms",
	"signatoryPrintedName",
	"designatedCorporateTitle",
	"signedAtDate",
	"documentStagingIds",
] as const

const REQUIRED_PREPARED_FIELD_KEYS = [
	"registeredCorporateName",
	"secDtiRegistrationNumber",
	"tin",
	"taxRegistrationType",
	"registeredHeadOfficeAddress",
	"whitelistedEmailDomains",
	"signatoryFullName",
	"signatoryCorporateTitle",
	"signatoryEmail",
	"signatoryPhone",
	"signatoryIdTypeAndNumber",
	"adminFullName",
	"adminCorporateTitle",
	"adminEmail",
	"adminPhone",
	"primaryObjective",
	"estimatedMonthlyVolume",
	"deploymentMethods",
	"inHouseLegalTeamStatus",
	"trainingScheduleOption",
	"approximateAttendees",
] as const satisfies readonly EnterpriseFormFieldKey[]

const ENTERPRISE_FORM_FIELD_KEY_SET = new Set<string>(ENTERPRISE_FORM_FIELD_KEYS)
const LOCKED_CUSTOMER_FIELD_KEY_SET = new Set<string>(LOCKED_CUSTOMER_FIELD_KEYS)

export class EnterpriseFormFieldValidationError extends Error {
	constructor(message: string) {
		super(message)
		this.name = "EnterpriseFormFieldValidationError"
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Keeps only the persisted business-field shape and normalizes text values
 * without attempting final application validation (which belongs to conversion).
 */
export function normalizePreparedValues(
	values: unknown
): Partial<Record<EnterpriseFormFieldKey, unknown>> {
	if (!isRecord(values)) {
		throw new EnterpriseFormFieldValidationError("Prepared form values must be an object")
	}

	const normalized: Partial<Record<EnterpriseFormFieldKey, unknown>> = {}
	for (const [key, value] of Object.entries(values)) {
		if (!ENTERPRISE_FORM_FIELD_KEY_SET.has(key)) {
			throw new EnterpriseFormFieldValidationError(`Unknown prepared form field: ${key}`)
		}
		normalized[key as EnterpriseFormFieldKey] = typeof value === "string" ? value.trim() : value
	}
	return normalized
}

/**
 * Validates sales' explicit opt-in policy. The default is deliberately empty:
 * every business field remains customer-locked until sales selects it.
 */
export function validateEditableFieldKeys(
	fieldKeys: readonly string[] | undefined = []
): EnterpriseFormFieldKey[] {
	const requested = new Set(fieldKeys)
	for (const key of requested) {
		if (!ENTERPRISE_FORM_FIELD_KEY_SET.has(key)) {
			throw new EnterpriseFormFieldValidationError(`Unknown editable field: ${key}`)
		}
		if (LOCKED_CUSTOMER_FIELD_KEY_SET.has(key)) {
			throw new EnterpriseFormFieldValidationError(`Field is permanently locked: ${key}`)
		}
	}

	return ENTERPRISE_FORM_FIELD_KEYS.filter(key => requested.has(key))
}

export function missingLockedRequiredPreparedFields(
	values: Partial<Record<EnterpriseFormFieldKey, unknown>>,
	editableFieldKeys: readonly EnterpriseFormFieldKey[]
): EnterpriseFormFieldKey[] {
	const editable = new Set<EnterpriseFormFieldKey>(editableFieldKeys)
	const missing = new Set<EnterpriseFormFieldKey>()

	for (const key of REQUIRED_PREPARED_FIELD_KEYS) {
		if (editable.has(key)) continue
		if (!hasPreparedValue(values[key])) missing.add(key)
	}

	if (values.trainingScheduleOption === "standard") {
		const standardSlotKeys = [
			"standardSlotTuesday",
			"standardSlotThursday",
			"standardSlotSaturday",
		] as const satisfies readonly EnterpriseFormFieldKey[]
		const hasLockedSlot = standardSlotKeys.some(key => values[key] === true)
		const hasEditableSlot = standardSlotKeys.some(key => editable.has(key))
		if (!hasLockedSlot && !hasEditableSlot) {
			missing.add("standardSlotTuesday")
		}
	}

	if (values.trainingScheduleOption === "custom") {
		for (const key of ["customSchedule1", "customSchedule2", "customSchedule3"] as const) {
			if (!editable.has(key) && !hasPreparedValue(values[key])) missing.add(key)
		}
	}

	return [...missing]
}

function hasPreparedValue(value: unknown): boolean {
	if (Array.isArray(value)) return value.length > 0
	if (typeof value === "string") return value.trim().length > 0
	if (typeof value === "boolean") return value
	return value !== null && value !== undefined
}
