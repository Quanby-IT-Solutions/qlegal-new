import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { PersonalTemplate, PersonalTemplateSummary } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { uploadLegalTemplateFile } from "@/features/legal-templates/api/legal-templates.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const client = orpcClient as any

type CreateInput = { title: string; description?: string | null; file: File }
type UpdateInput = { id: string; title?: string; description?: string | null; contentHtml?: string }

async function invalidateList(queryClient: ReturnType<typeof useQueryClient>) {
	await queryClient.invalidateQueries({ queryKey: api.legalTemplates.listPersonalTemplates.key() })
}

/** The ENP's own uploaded documents. ENP-only: pass `enabled: false` for anyone else. */
export function usePersonalTemplatesQuery({ enabled = true }: { enabled?: boolean } = {}) {
	return useQuery<PersonalTemplateSummary[]>({
		...api.legalTemplates.listPersonalTemplates.queryOptions({ staleTime: 30 * 1000 }),
		enabled,
	})
}

export function usePersonalTemplateQuery(id: string) {
	return useQuery<PersonalTemplate>({
		...api.legalTemplates.getPersonalTemplate.queryOptions({ input: { id } }),
		// The editor owns the document once it is open; a background refetch would reset it.
		staleTime: Infinity,
		refetchOnWindowFocus: false,
	})
}

/** Uploads the DOCX, then has the backend convert it into an editable document. */
export function useCreatePersonalTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation<PersonalTemplate, Error, CreateInput>({
		mutationFn: async ({ title, description, file }) => {
			const { fileObjectId } = await uploadLegalTemplateFile(file)
			return client.legalTemplates.createPersonalTemplate({
				title,
				description: description || null,
				fileObjectId,
				fileName: file.name,
			})
		},
		onSuccess: () => invalidateList(queryClient),
	})
}

/** An empty page to write from scratch, no Word file needed. */
export function useCreateBlankPersonalTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation<PersonalTemplate, Error, { title: string }>({
		mutationFn: input => client.legalTemplates.createBlankPersonalTemplate(input),
		onSuccess: () => invalidateList(queryClient),
	})
}

export function useUpdatePersonalTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation<PersonalTemplate, Error, UpdateInput>({
		mutationFn: input => client.legalTemplates.updatePersonalTemplate(input),
		onSuccess: updated => {
			queryClient.setQueryData(
				api.legalTemplates.getPersonalTemplate.queryKey({ input: { id: updated.id } }),
				updated
			)
			return invalidateList(queryClient)
		},
	})
}

export function useDeletePersonalTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation<{ id: string }, Error, { id: string }>({
		mutationFn: input => client.legalTemplates.deletePersonalTemplate(input),
		onSuccess: () => invalidateList(queryClient),
	})
}
