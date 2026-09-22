import type {
	EnterpriseDeploymentMethod,
	EnterpriseInHouseLegalTeamStatus,
	EnterprisePreparedEditableFieldKey,
	EnterprisePreparedFieldKey,
	EnterpriseTaxRegistrationType,
	EnterpriseTrainingScheduleOption,
} from "@repo/contracts"

export type EnterprisePreparedFormFieldInput = "text" | "textarea" | "select" | "checkboxes"

interface EnterprisePreparedFormFieldOption {
	value: string
	label: string
}

export interface EnterprisePreparedFormField {
	key: EnterprisePreparedFieldKey
	label: string
	group: string
	input: EnterprisePreparedFormFieldInput
	description?: string
	options?: EnterprisePreparedFormFieldOption[]
	customerEditable: boolean
	permanentlyLocked?: boolean
}

const REQUIRED_PREPARED_FIELD_KEYS = [
	"registeredCorporateName",
	"secDtiRegistrationNumber",
	"tin",
	"taxRegistrationType",
	"registeredHeadOfficeAddress",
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
] as const satisfies readonly EnterprisePreparedFieldKey[]

export const ENTERPRISE_PREPARED_FORM_FIELDS: readonly EnterprisePreparedFormField[] = [
	{
		key: "registeredCorporateName",
		label: "Registered corporate name",
		group: "Company",
		input: "text",
		customerEditable: true,
	},
	{
		key: "tradeDbaName",
		label: "Trade / DBA name",
		group: "Company",
		input: "text",
		customerEditable: true,
	},
	{
		key: "secDtiRegistrationNumber",
		label: "SEC / DTI registration number",
		group: "Company",
		input: "text",
		customerEditable: true,
	},
	{ key: "tin", label: "TIN", group: "Company", input: "text", customerEditable: true },
	{
		key: "taxRegistrationType",
		label: "Tax registration type",
		group: "Company",
		input: "select",
		options: [
			{ value: "vat" satisfies EnterpriseTaxRegistrationType, label: "VAT" },
			{ value: "non_vat" satisfies EnterpriseTaxRegistrationType, label: "Non-VAT" },
		],
		customerEditable: true,
	},
	{
		key: "registeredHeadOfficeAddress",
		label: "Registered head office address",
		group: "Company",
		input: "textarea",
		customerEditable: true,
	},
	{
		key: "primaryCorporateWebsite",
		label: "Primary corporate website",
		group: "Company",
		input: "text",
		customerEditable: true,
	},
	{
		key: "whitelistedEmailDomains",
		label: "Whitelisted email domains",
		group: "Company",
		input: "text",
		customerEditable: true,
	},
	{
		key: "signatoryFullName",
		label: "Signatory full name",
		group: "Authorized signatory",
		input: "text",
		customerEditable: false,
		permanentlyLocked: true,
	},
	{
		key: "signatoryCorporateTitle",
		label: "Signatory corporate title",
		group: "Authorized signatory",
		input: "text",
		customerEditable: true,
	},
	{
		key: "signatoryEmail",
		label: "Signatory email",
		group: "Authorized signatory",
		input: "text",
		customerEditable: true,
	},
	{
		key: "signatoryPhone",
		label: "Signatory phone",
		group: "Authorized signatory",
		input: "text",
		customerEditable: true,
	},
	{
		key: "signatoryIdTypeAndNumber",
		label: "Signatory ID type and number",
		group: "Authorized signatory",
		input: "text",
		customerEditable: true,
	},
	{
		key: "adminFullName",
		label: "Administrator full name",
		group: "Company administrator",
		input: "text",
		customerEditable: true,
	},
	{
		key: "adminCorporateTitle",
		label: "Administrator corporate title",
		group: "Company administrator",
		input: "text",
		customerEditable: true,
	},
	{
		key: "adminEmail",
		label: "Administrator email",
		group: "Company administrator",
		input: "text",
		customerEditable: true,
	},
	{
		key: "adminPhone",
		label: "Administrator phone",
		group: "Company administrator",
		input: "text",
		customerEditable: true,
	},
	{
		key: "primaryObjective",
		label: "Primary objective",
		group: "Scope",
		input: "textarea",
		customerEditable: true,
	},
	{
		key: "estimatedMonthlyVolume",
		label: "Estimated monthly volume",
		group: "Scope",
		input: "text",
		customerEditable: true,
	},
	{
		key: "deploymentMethods",
		label: "Deployment methods",
		group: "Scope",
		input: "checkboxes",
		options: [
			{
				value: "web_platform_only" satisfies EnterpriseDeploymentMethod,
				label: "Web platform only",
			},
			{
				value: "api_sandbox_integration" satisfies EnterpriseDeploymentMethod,
				label: "API / sandbox integration",
			},
			{
				value: "corporate_website" satisfies EnterpriseDeploymentMethod,
				label: "Corporate website embedding",
			},
		],
		customerEditable: true,
	},
	{
		key: "inHouseLegalTeamStatus",
		label: "In-house legal team",
		group: "Scope",
		input: "select",
		options: [
			{
				value: "yes_in_house_enps" satisfies EnterpriseInHouseLegalTeamStatus,
				label: "Yes, in-house ENPs",
			},
			{
				value: "no_ondemand_network" satisfies EnterpriseInHouseLegalTeamStatus,
				label: "No, use on-demand network",
			},
			{
				value: "hybrid_fallback_ondemand" satisfies EnterpriseInHouseLegalTeamStatus,
				label: "Hybrid with on-demand fallback",
			},
		],
		customerEditable: true,
	},
	{
		key: "trainingScheduleOption",
		label: "Training schedule option",
		group: "Training",
		input: "select",
		options: [
			{
				value: "standard" satisfies EnterpriseTrainingScheduleOption,
				label: "Standard weekly slots",
			},
			{
				value: "custom" satisfies EnterpriseTrainingScheduleOption,
				label: "Custom requested times",
			},
		],
		customerEditable: true,
	},
	{
		key: "standardSlotTuesday",
		label: "Tuesday 10:00 AM - 11:00 AM PHT",
		group: "Training",
		input: "select",
		options: [
			{ value: "true", label: "Selected" },
			{ value: "false", label: "Not selected" },
		],
		customerEditable: true,
	},
	{
		key: "standardSlotThursday",
		label: "Thursday 2:00 PM - 3:00 PM PHT",
		group: "Training",
		input: "select",
		options: [
			{ value: "true", label: "Selected" },
			{ value: "false", label: "Not selected" },
		],
		customerEditable: true,
	},
	{
		key: "standardSlotSaturday",
		label: "Saturday 1:00 PM - 3:00 PM PHT",
		group: "Training",
		input: "select",
		options: [
			{ value: "true", label: "Selected" },
			{ value: "false", label: "Not selected" },
		],
		customerEditable: true,
	},
	{
		key: "customSchedule1",
		label: "Custom schedule option 1",
		group: "Training",
		input: "text",
		customerEditable: true,
	},
	{
		key: "customSchedule2",
		label: "Custom schedule option 2",
		group: "Training",
		input: "text",
		customerEditable: true,
	},
	{
		key: "customSchedule3",
		label: "Custom schedule option 3",
		group: "Training",
		input: "text",
		customerEditable: true,
	},
	{
		key: "approximateAttendees",
		label: "Approximate attendees",
		group: "Training",
		input: "text",
		customerEditable: true,
	},
]

export const ENTERPRISE_PREPARED_FORM_GROUPS = [
	"Company",
	"Authorized signatory",
	"Company administrator",
	"Scope",
	"Training",
] as const

export const ENTERPRISE_SALES_PREPARED_FORM_GROUPS = [
	"Company",
	"Authorized signatory",
	"Company administrator",
	"Scope",
] as const satisfies readonly (typeof ENTERPRISE_PREPARED_FORM_GROUPS)[number][]

/** All fields the customer may edit unless sales explicitly locks them. */
export function defaultEditablePreparedEnterpriseFields(): EnterprisePreparedEditableFieldKey[] {
	return ENTERPRISE_PREPARED_FORM_FIELDS.filter(
		(field): field is EnterprisePreparedFormField & { key: EnterprisePreparedEditableFieldKey } =>
			field.customerEditable && isEnterprisePreparedEditableField(field.key)
	).map(field => field.key)
}

export function isEnterprisePreparedEditableField(
	key: EnterprisePreparedFieldKey
): key is EnterprisePreparedEditableFieldKey {
	return key !== "signatoryFullName"
}

export function isEnterprisePreparedFieldRequired(key: EnterprisePreparedFieldKey): boolean {
	return REQUIRED_PREPARED_FIELD_KEYS.includes(key as (typeof REQUIRED_PREPARED_FIELD_KEYS)[number])
}

export function missingLockedRequiredPreparedEnterpriseFields(
	values: Partial<Record<EnterprisePreparedFieldKey, unknown>>,
	editableFieldKeys: readonly EnterprisePreparedEditableFieldKey[]
): string[] {
	const editable = new Set<EnterprisePreparedFieldKey>(editableFieldKeys)
	const missing = new Set<EnterprisePreparedFieldKey>()
	for (const key of REQUIRED_PREPARED_FIELD_KEYS) {
		if (editable.has(key)) continue
		if (!hasPreparedValue(values[key])) missing.add(key)
	}

	const trainingScheduleOption = values.trainingScheduleOption
	if (trainingScheduleOption === "standard") {
		const standardSlotKeys = [
			"standardSlotTuesday",
			"standardSlotThursday",
			"standardSlotSaturday",
		] as const satisfies readonly EnterprisePreparedFieldKey[]
		const hasLockedSlot = standardSlotKeys.some(key => values[key] === true)
		const hasEditableSlot = standardSlotKeys.some(key => editable.has(key))
		if (!hasLockedSlot && !hasEditableSlot) {
			missing.add("standardSlotTuesday")
		}
	}
	if (trainingScheduleOption === "custom") {
		for (const key of ["customSchedule1", "customSchedule2", "customSchedule3"] as const) {
			if (!editable.has(key) && !hasPreparedValue(values[key])) missing.add(key)
		}
	}

	const labelsByKey = new Map(
		ENTERPRISE_PREPARED_FORM_FIELDS.map(field => [field.key, field.label])
	)
	return [...missing].map(key => labelsByKey.get(key) ?? key)
}

function hasPreparedValue(value: unknown): boolean {
	if (Array.isArray(value)) return value.length > 0
	if (typeof value === "string") return value.trim().length > 0
	if (typeof value === "boolean") return value
	return value !== null && value !== undefined
}
