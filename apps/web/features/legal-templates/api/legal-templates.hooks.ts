"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { TemplateId } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { env } from "@/env"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = orpc as any

type LegalTemplateFormSource = "default" | "enp_upload" | "custom"

type LegalTemplateFormsInput = {
	templateId?: TemplateId
	source?: LegalTemplateFormSource
}

type LegalTemplateUploadInput = {
	templateId: TemplateId
	title?: string
	description?: string | null
	fileObjectId: string
	fileName: string
	contentType: string
	sizeBytes: number
	activateAfterValidation?: boolean
}

type CustomLegalTemplateFormInput = Omit<
	LegalTemplateUploadInput,
	"templateId" | "activateAfterValidation"
>

type DeleteLegalTemplateUploadInput = {
	formId: string
}

type LegalTemplateUploadAccessInput = {
	uploadId: string
}

type LegalTemplateFormIdInput = {
	formId: string
}

const LEGAL_TEMPLATE_MAX_BYTES = 50 * 1024 * 1024
const LEGAL_TEMPLATE_DOCX_MIME =
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document"

function legalTemplatesQueryKey() {
	return api.legalTemplates.key()
}

async function invalidateLegalTemplateQueries(queryClient: ReturnType<typeof useQueryClient>) {
	await queryClient.invalidateQueries({
		queryKey: legalTemplatesQueryKey(),
	})
}

function validateLegalTemplateUploadFile(file: File): string | null {
	const mime = file.type.toLowerCase()
	const name = file.name.toLowerCase()
	const allowed =
		mime === "application/pdf" ||
		mime === LEGAL_TEMPLATE_DOCX_MIME ||
		(!mime && (name.endsWith(".pdf") || name.endsWith(".docx")))
	if (!allowed) {
		return "Upload a PDF or DOCX file."
	}
	if (file.size > LEGAL_TEMPLATE_MAX_BYTES) {
		return "File must be 50MB or smaller."
	}
	if (file.size <= 0) {
		return "File is empty."
	}
	return null
}

async function readUploadErrorMessage(res: Response): Promise<string> {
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
		/* ignore parse errors */
	}
	return `Upload failed (${res.status})`
}

export async function uploadLegalTemplateFile(file: File): Promise<{ fileObjectId: string }> {
	const err = validateLegalTemplateUploadFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/legal-template-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) {
		throw new Error("Upload succeeded but no file id was returned")
	}
	return { fileObjectId: data.fileObjectId }
}

export function useLegalTemplateFormsQuery(input: LegalTemplateFormsInput = {}) {
	return useQuery(
		api.legalTemplates.listForms.queryOptions({
			input,
			staleTime: 30 * 1000,
		})
	)
}

export function useLegalTemplateFieldsQuery(formId: string | null) {
	return useQuery({
		...api.legalTemplates.listFields.queryOptions({ input: { formId: formId ?? "" } }),
		enabled: Boolean(formId),
	})
}

export function useUpsertLegalTemplateFieldsMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.legalTemplates.upsertFields.mutationOptions({
			onSuccess: (_data: unknown, variables: LegalTemplateFormIdInput) => {
				queryClient.invalidateQueries({
					queryKey: api.legalTemplates.listFields.key({ input: { formId: variables.formId } }),
				})
				queryClient.invalidateQueries({ queryKey: api.legalTemplates.listForms.key() })
			},
		})
	)
}

export function useValidateLegalTemplateUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.legalTemplates.validateUpload.mutationOptions({
			onSuccess: () => invalidateLegalTemplateQueries(queryClient),
		})
	)
}

export function useLegalTemplateFormDraftQuery(formId: string | null) {
	return useQuery({
		...api.legalTemplates.getFormDraft.queryOptions({ input: { formId: formId ?? "" } }),
		enabled: Boolean(formId),
	})
}

export function useLegalTemplateFormPreviewQuery(formId: string | null) {
	return useQuery({
		...api.legalTemplates.getFormPreview.queryOptions({ input: { formId: formId ?? "" } }),
		enabled: Boolean(formId),
	})
}

export function useUpsertLegalTemplateFormDraftMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.legalTemplates.upsertFormDraft.mutationOptions({
			onSuccess: (_data: unknown, variables: LegalTemplateFormIdInput) => {
				queryClient.invalidateQueries({
					queryKey: api.legalTemplates.getFormDraft.key({ input: { formId: variables.formId } }),
				})
			},
		})
	)
}

export async function exportCustomLegalTemplate(input: {
	formId: string
	format: "docx" | "pdf"
	values: Record<string, unknown>
}) {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const response = await fetch(`${base}/v1/legal-templates/forms/${input.formId}/render`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify({ format: input.format, values: input.values }),
	})

	if (!response.ok) {
		throw new Error(await response.text())
	}

	const blob = await response.blob()
	const disposition = response.headers.get("Content-Disposition") ?? ""
	const fileName = disposition.match(/filename="([^"]+)"/)?.[1] ?? `legal-template.${input.format}`
	const url = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = url
	link.download = fileName
	link.click()
	URL.revokeObjectURL(url)
}

export function useRegisterLegalTemplateUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: LegalTemplateUploadInput) =>
			(orpcClient as any).legalTemplates.registerUpload(input),
		onSuccess: async () => {
			await invalidateLegalTemplateQueries(queryClient)
		},
	})
}

export function useCreateCustomLegalTemplateFormMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CustomLegalTemplateFormInput) =>
			(orpcClient as any).legalTemplates.createCustomForm(input),
		onSuccess: async () => {
			await invalidateLegalTemplateQueries(queryClient)
		},
	})
}

export function useDeleteLegalTemplateUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DeleteLegalTemplateUploadInput) =>
			(orpcClient as any).legalTemplates.deleteUpload(input),
		onSuccess: async () => {
			await invalidateLegalTemplateQueries(queryClient)
		},
	})
}

export function useLegalTemplateUploadAccessMutation() {
	return useMutation({
		mutationFn: async (input: LegalTemplateUploadAccessInput) =>
			(orpcClient as any).legalTemplates.getUploadAccess(input),
	})
}

/** Load the saved draft for a given template from the database. Returns null if no draft yet. */
export function useLegalTemplateDraftQuery(templateId: TemplateId) {
	return useQuery(
		api.legalTemplates.getDraft.queryOptions({
			input: { templateId },
			staleTime: 30 * 1000,
		})
	)
}

/** Upsert (save) the current form data to the database. */
export function useUpsertLegalTemplateDraftMutation() {
	const queryClient = useQueryClient()
	type UpsertDraftInput = { templateId: TemplateId; data: Record<string, unknown> }

	return useMutation<unknown, Error, UpsertDraftInput>({
		mutationFn: async (input: UpsertDraftInput) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(orpcClient as any).legalTemplates.upsertDraft(input),
		onSuccess: async (_result, variables) => {
			await queryClient.invalidateQueries({
				queryKey: [
					...api.legalTemplates.getDraft.key(),
					{ input: { templateId: variables.templateId } },
				],
			})
		},
	})
}

export type LegalTemplateSavedDocument = {
	id: string
	templateId: TemplateId
	title: string
	data: Record<string, unknown>
	createdAt: string
	updatedAt: string
}

type CreateSavedDocumentInput = Pick<LegalTemplateSavedDocument, "templateId" | "title" | "data">
type UpdateSavedDocumentInput = { id: string; title?: string; data?: Record<string, unknown> }

async function invalidateSavedDocuments(queryClient: ReturnType<typeof useQueryClient>) {
	await queryClient.invalidateQueries({ queryKey: api.legalTemplates.listSavedDocuments.key() })
}

/**
 * Filled-in templates the user saved under their own titles, most recently updated first.
 * Saving is ENP-only, so pass `enabled: false` for anyone else rather than call a forbidden API.
 */
export function useLegalTemplateSavedDocumentsQuery({
	enabled = true,
}: { enabled?: boolean } = {}) {
	return useQuery<LegalTemplateSavedDocument[]>({
		...api.legalTemplates.listSavedDocuments.queryOptions({ staleTime: 30 * 1000 }),
		enabled,
	})
}

export function useCreateLegalTemplateSavedDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation<LegalTemplateSavedDocument, Error, CreateSavedDocumentInput>({
		mutationFn: async input =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(orpcClient as any).legalTemplates.createSavedDocument(input),
		onSuccess: () => invalidateSavedDocuments(queryClient),
	})
}

export function useUpdateLegalTemplateSavedDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation<LegalTemplateSavedDocument, Error, UpdateSavedDocumentInput>({
		mutationFn: async input =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(orpcClient as any).legalTemplates.updateSavedDocument(input),
		onSuccess: () => invalidateSavedDocuments(queryClient),
	})
}

export function useDeleteLegalTemplateSavedDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation<{ id: string }, Error, { id: string }>({
		mutationFn: async input =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(orpcClient as any).legalTemplates.deleteSavedDocument(input),
		onSuccess: () => invalidateSavedDocuments(queryClient),
	})
}
