"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { TemplateId } from "@repo/contracts"

import { env } from "@/env"
import { orpc, orpcClient } from "@/services/orpc/client"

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
}

type CustomLegalTemplateFormInput = Omit<LegalTemplateUploadInput, "templateId">

type DeleteLegalTemplateUploadInput = {
	formId: string
}

type LegalTemplateUploadAccessInput = {
	uploadId: string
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
