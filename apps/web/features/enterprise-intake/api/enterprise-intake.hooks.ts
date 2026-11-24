import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"
import { env } from "@/env"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export interface IntakeFieldDefinition {
	key: string
	label: string
	type: "text" | "number" | "date" | "select" | "textarea" | "phone"
	required?: boolean
	section?: string
	placeholder?: string
	options?: string[]
	sortOrder?: number
	prefillFrom?: IntakeFieldPrefill
}

export type IntakeFieldPrefill =
	| "sub_org_name"
	| "employee_label"
	| "today"
	| "client_name"
	| "client_email"

export const INTAKE_FIELD_PREFILL_OPTIONS: Array<{ value: IntakeFieldPrefill; label: string }> = [
	{ value: "client_name", label: "Buyer name (from account after QR scan)" },
	{ value: "client_email", label: "Buyer email (from account after QR scan)" },
	{ value: "employee_label", label: "Employee on QR code" },
	{ value: "sub_org_name", label: "Firm name" },
	{ value: "today", label: "Today's date" },
]

export function inferPrefillForFieldKey(key: string): IntakeFieldPrefill | undefined {
	const normalized = key.toLowerCase().trim()
	if (
		/^(buyer|client|customer|purchaser)_name$/.test(normalized) ||
		normalized === "buyer" ||
		normalized === "client"
	) {
		return "client_name"
	}
	if (/^(buyer|client|customer)_email$/.test(normalized) || normalized === "email") {
		return "client_email"
	}
	if (/^(dealership|firm|company|seller)_name$/.test(normalized)) {
		return "sub_org_name"
	}
	if (/^(employee|agent|sales|referr)/.test(normalized)) {
		return "employee_label"
	}
	if (/^(date_of|sale_date|document_date|today)/.test(normalized) || normalized === "date") {
		return "today"
	}
	return undefined
}

export function fieldLabelFromKey(key: string): string {
	return key
		.split("_")
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ")
}

export function fieldsFromTemplateKeys(keys: string[]): IntakeFieldDefinition[] {
	return keys.map((key, index) => {
		const prefillFrom = inferPrefillForFieldKey(key)
		return {
			key,
			label: fieldLabelFromKey(key),
			type: "text" as const,
			required: !prefillFrom,
			prefillFrom,
			sortOrder: index,
		}
	})
}

export interface EnterpriseIntakeWorkflow {
	id: string
	subOrgId: string
	legalTemplateFormId: string | null
	legalTemplateTitle: string | null
	defaultEnpUserId: string | null
	defaultEnpName: string | null
	fields: IntakeFieldDefinition[]
	documentTitle: string
	notarizationType: NotarizationType
	signerAdmissionMode: "shared_room" | "queued_1to1"
	isActive: boolean
}

export type NotarizationType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"
	| "inspection_request"
	| "reproduction_request"

export interface EnterpriseIntakeEnpTemplateOption {
	id: string
	title: string
	fieldKeys: string[]
}

export interface EnterpriseIntakeEnpOption {
	userId: string
	name: string
	email: string
}

export interface EnterpriseIntakeToken {
	id: string
	employeeLabel: string
	inviteUrl: string
	overrideEnpUserId: string | null
	overrideEnpName: string | null
	revokedAt: string | null
	lastUsedAt: string | null
	useCount: number
	createdAt: string
}

export interface EnterpriseIntakeSubmission {
	id: string
	employeeLabel: string
	clientName: string
	clientEmail: string
	assignedEnpName: string | null
	status: "submitted" | "document_ready" | "assigned" | "completed" | "failed"
	documentReviewRequestId: string | null
	createdAt: string
}

export interface EnterpriseIntakeResolve {
	token: string
	orgName: string
	photoUrl: string | null
	primaryColor: string | null
	employeeLabel: string
	documentTitle: string
	fields: IntakeFieldDefinition[]
	requiresAuth: true
}

export interface EnterpriseIntakeSubmitInput {
	token: string
	formValues: Record<string, unknown>
}

export interface EnterpriseIntakeSubmitResult {
	submissionId: string
	orgName: string
	assignedEnpName: string
	documentReviewRequestId: string
	status: "assigned"
	nextUrl: string
}

export interface UpsertEnterpriseIntakeWorkflowInput {
	documentTitle: string
	fields: IntakeFieldDefinition[]
	defaultEnpUserId: string | null
	legalTemplateFormId: string
	notarizationType: NotarizationType
	signerAdmissionMode?: "shared_room"
}

export interface CreateEnterpriseIntakeTokenInput {
	employeeLabel: string
	overrideEnpUserId?: string | null
}

export function normalizeIntakeFields(fields: IntakeFieldDefinition[]): IntakeFieldDefinition[] {
	return fields.map((field, index) => ({
		...field,
		required: field.required ?? false,
		sortOrder: field.sortOrder ?? index,
	}))
}

export const DEFAULT_MOTORCYCLE_INTAKE_FIELDS: IntakeFieldDefinition[] = normalizeIntakeFields([
	{
		key: "buyer_name",
		label: "Buyer name",
		type: "text",
		required: true,
		section: "Buyer",
		prefillFrom: "client_name",
	},
	{
		key: "buyer_address",
		label: "Buyer address",
		type: "textarea",
		required: true,
		section: "Buyer",
	},
	{ key: "buyer_id_type", label: "Buyer ID type", type: "text", required: true, section: "Buyer" },
	{
		key: "buyer_id_number",
		label: "Buyer ID number",
		type: "text",
		required: true,
		section: "Buyer",
	},
	{ key: "seller_name", label: "Seller name", type: "text", required: true, section: "Seller" },
	{ key: "vehicle_make", label: "Vehicle make", type: "text", required: true, section: "Vehicle" },
	{
		key: "vehicle_model",
		label: "Vehicle model",
		type: "text",
		required: true,
		section: "Vehicle",
	},
	{
		key: "vehicle_year",
		label: "Vehicle year",
		type: "number",
		required: true,
		section: "Vehicle",
	},
	{
		key: "engine_number",
		label: "Engine number",
		type: "text",
		required: true,
		section: "Vehicle",
	},
	{
		key: "chassis_number",
		label: "Chassis number",
		type: "text",
		required: true,
		section: "Vehicle",
	},
	{ key: "plate_number", label: "Plate number", type: "text", section: "Vehicle" },
	{
		key: "purchase_price",
		label: "Purchase price",
		type: "number",
		required: true,
		section: "Sale",
	},
	{ key: "date_of_sale", label: "Date of sale", type: "date", required: true, section: "Sale" },
])

export function useEnterpriseIntakeWorkflowQuery(enabled = true) {
	return useQuery<EnterpriseIntakeWorkflow | null>({
		...api.enterpriseIntake.getWorkflow.queryOptions({
			staleTime: 30 * 1000,
			enabled,
		}),
	})
}

export function useEnterpriseIntakeEnpsQuery(enabled = true) {
	return useQuery<{ items: EnterpriseIntakeEnpOption[] }>({
		...api.enterpriseIntake.listSubOrgEnps.queryOptions({
			staleTime: 60 * 1000,
			enabled,
		}),
	})
}

export function useEnterpriseIntakeEnpTemplatesQuery(enpUserId: string | null, enabled = true) {
	return useQuery<{ items: EnterpriseIntakeEnpTemplateOption[] }>({
		...api.enterpriseIntake.listEnpTemplates.queryOptions({
			input: { enpUserId: enpUserId ?? "" },
			staleTime: 60 * 1000,
			enabled: enabled && Boolean(enpUserId?.trim()),
		}),
	})
}

const INTAKE_TEMPLATE_DOCX_MIME =
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const INTAKE_TEMPLATE_MAX_BYTES = 50 * 1024 * 1024

function validateIntakeTemplateUploadFile(file: File): string | null {
	const mime = file.type.toLowerCase()
	const name = file.name.toLowerCase()
	const isDocx = mime === INTAKE_TEMPLATE_DOCX_MIME || name.endsWith(".docx")
	if (!isDocx) {
		return "Upload a DOCX file with {{placeholders}}. PDF cannot be auto-filled for intake."
	}
	if (file.size > INTAKE_TEMPLATE_MAX_BYTES) {
		return "File must be 50MB or smaller."
	}
	if (file.size <= 0) {
		return "File is empty."
	}
	return null
}

async function readIntakeUploadErrorMessage(res: Response): Promise<string> {
	try {
		const body = (await res.json()) as {
			message?: string | string[]
			error?: { message?: string | string[] }
		}
		const nested = body.error?.message
		if (typeof nested === "string" && nested.trim()) return nested.trim()
		if (Array.isArray(nested) && nested.length > 0) return nested.join(", ")
		if (typeof body.message === "string" && body.message.trim()) return body.message.trim()
		if (Array.isArray(body.message) && body.message.length > 0) return body.message.join(", ")
	} catch {
		/* ignore */
	}
	return `Upload failed (${res.status})`
}

export async function uploadIntakeTemplateFile(file: File): Promise<{ fileObjectId: string }> {
	const err = validateIntakeTemplateUploadFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/enterprise-intake-template-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readIntakeUploadErrorMessage(res))
	}

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) {
		throw new Error("Upload succeeded but no file id was returned")
	}
	return { fileObjectId: data.fileObjectId }
}

export interface RegisterEnterpriseIntakeTemplateInput {
	enpUserId: string
	title: string
	description?: string | null
	fileObjectId: string
	fileName: string
	contentType: string
	sizeBytes: number
}

export function useRegisterEnterpriseIntakeTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: RegisterEnterpriseIntakeTemplateInput) =>
			(
				orpcClient as {
					enterpriseIntake: {
						registerTemplate: (
							input: RegisterEnterpriseIntakeTemplateInput
						) => Promise<EnterpriseIntakeEnpTemplateOption>
					}
				}
			).enterpriseIntake.registerTemplate(input),
		onSuccess: (_data, variables) => {
			void queryClient.invalidateQueries({
				queryKey: api.enterpriseIntake.listEnpTemplates.queryOptions({
					input: { enpUserId: variables.enpUserId },
				}).queryKey,
			})
		},
	})
}

export function useUpsertEnterpriseIntakeWorkflowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: UpsertEnterpriseIntakeWorkflowInput) =>
			(
				orpcClient as {
					enterpriseIntake: {
						upsertWorkflow: (
							input: UpsertEnterpriseIntakeWorkflowInput
						) => Promise<EnterpriseIntakeWorkflow>
					}
				}
			).enterpriseIntake.upsertWorkflow(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({
				queryKey: api.enterpriseIntake.getWorkflow.queryOptions().queryKey,
			})
		},
	})
}

export function useEnterpriseIntakeTokensQuery(includeRevoked = false, enabled = true) {
	return useQuery<{ items: EnterpriseIntakeToken[] }>({
		...api.enterpriseIntake.listTokens.queryOptions({
			input: { includeRevoked },
			staleTime: 15 * 1000,
			enabled,
		}),
	})
}

export function useCreateEnterpriseIntakeTokenMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: CreateEnterpriseIntakeTokenInput) =>
			(
				orpcClient as {
					enterpriseIntake: {
						createToken: (input: CreateEnterpriseIntakeTokenInput) => Promise<EnterpriseIntakeToken>
					}
				}
			).enterpriseIntake.createToken(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({
				queryKey: api.enterpriseIntake.listTokens.key(),
			})
		},
	})
}

export function useRevokeEnterpriseIntakeTokenMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: string }) =>
			(
				orpcClient as {
					enterpriseIntake: {
						revokeToken: (input: { id: string }) => Promise<{ ok: true }>
					}
				}
			).enterpriseIntake.revokeToken(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({
				queryKey: api.enterpriseIntake.listTokens.key(),
			})
		},
	})
}

export function useEnterpriseIntakeSubmissionsQuery(enabled = true) {
	return useQuery<{ items: EnterpriseIntakeSubmission[] }>({
		...api.enterpriseIntake.listSubmissions.queryOptions({
			staleTime: 15 * 1000,
			enabled,
		}),
	})
}

export function useEnterpriseIntakeResolveQuery(token: string | null) {
	return useQuery<EnterpriseIntakeResolve>({
		...api.enterpriseIntake.resolve.queryOptions({
			input: { token: token ?? "" },
			staleTime: 60 * 1000,
			enabled: Boolean(token?.trim()),
		}),
	})
}

export function useEnterpriseIntakeSubmitMutation() {
	return useMutation({
		mutationFn: (input: EnterpriseIntakeSubmitInput) =>
			(
				orpcClient as {
					enterpriseIntake: {
						submit: (input: EnterpriseIntakeSubmitInput) => Promise<EnterpriseIntakeSubmitResult>
					}
				}
			).enterpriseIntake.submit(input),
	})
}
