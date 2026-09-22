"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EnterprisePreparedEditableFieldKey,
	PreparedEnterpriseFormManagement,
	PreparedEnterpriseFormValues,
	PublicPreparedEnterpriseDocumentUpload,
	PublicPreparedEnterpriseDocumentUploadResult,
	PublicPreparedEnterpriseFormResolve,
	PublicPreparedEnterpriseFormSubmit,
	PublicPreparedEnterpriseFormSubmitResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export interface CreatePreparedEnterpriseFormInput {
	salesLeadId?: number
	conversationId?: string
	values?: PreparedEnterpriseFormValues
	editableFieldKeys?: EnterprisePreparedEditableFieldKey[]
}

export interface UpdatePreparedEnterpriseFormInput {
	id: string
	values?: PreparedEnterpriseFormValues
	editableFieldKeys?: EnterprisePreparedEditableFieldKey[]
}

export interface DeletePreparedEnterpriseFormDraftInput {
	id: string
}

export interface DeletePreparedEnterpriseFormDraftResult {
	ok: true
	id: string
}

export interface CreatePreparedEnterpriseLinkInput {
	id: string
}

export interface CreatePreparedEnterpriseLinkResult {
	url: string
	link: PreparedEnterpriseFormManagement["links"][number]
}

export interface RevokePreparedEnterpriseLinkInput {
	id: string
	linkId: string
}

export interface RevokePreparedEnterpriseLinkResult {
	ok: true
	link: PreparedEnterpriseFormManagement["links"][number]
}

interface EnterprisePrefilledFormsClient {
	enterprisePrefilledForms: {
		createDraft: (
			input: CreatePreparedEnterpriseFormInput
		) => Promise<PreparedEnterpriseFormManagement>
		createDraftForConversation: (
			input: CreatePreparedEnterpriseFormInput
		) => Promise<PreparedEnterpriseFormManagement>
		createStandaloneDraft: (
			input: CreatePreparedEnterpriseFormInput
		) => Promise<PreparedEnterpriseFormManagement>
		updateDraft: (
			input: UpdatePreparedEnterpriseFormInput
		) => Promise<PreparedEnterpriseFormManagement>
		getById: (input: { id: string }) => Promise<PreparedEnterpriseFormManagement>
		deleteDraft: (
			input: DeletePreparedEnterpriseFormDraftInput
		) => Promise<DeletePreparedEnterpriseFormDraftResult>
		createLink: (
			input: CreatePreparedEnterpriseLinkInput
		) => Promise<CreatePreparedEnterpriseLinkResult>
		revokeLink: (
			input: RevokePreparedEnterpriseLinkInput
		) => Promise<RevokePreparedEnterpriseLinkResult>
		submit: (
			input: PublicPreparedEnterpriseFormSubmit
		) => Promise<PublicPreparedEnterpriseFormSubmitResult>
		uploadDocument: (
			input: PublicPreparedEnterpriseDocumentUpload
		) => Promise<PublicPreparedEnterpriseDocumentUploadResult>
	}
}

function enterprisePreparedFormsClient() {
	return orpcClient as unknown as EnterprisePrefilledFormsClient
}

function invalidatePreparedFormQueries(
	queryClient: ReturnType<typeof useQueryClient>,
	args: { salesLeadId?: number | null; conversationId?: string | null } = {}
) {
	void queryClient.invalidateQueries({
		queryKey: api.enterprisePrefilledForms.getBySalesLead.key(),
	})
	void queryClient.invalidateQueries({
		queryKey: api.enterprisePrefilledForms.getByConversation.key(),
	})
	void queryClient.invalidateQueries({
		queryKey: api.enterprisePrefilledForms.getById.key(),
	})
	if (api.admin?.getSalesLead?.key) {
		void queryClient.invalidateQueries({ queryKey: api.admin.getSalesLead.key() })
	}
	if (api.admin?.listSalesLeads?.key) {
		void queryClient.invalidateQueries({ queryKey: api.admin.listSalesLeads.key() })
	}
	if (args.salesLeadId) {
		void queryClient.invalidateQueries({
			queryKey: api.enterprisePrefilledForms.getBySalesLead.queryOptions({
				input: { salesLeadId: args.salesLeadId },
			}).queryKey,
		})
	}
	if (args.conversationId) {
		void queryClient.invalidateQueries({
			queryKey: api.enterprisePrefilledForms.getByConversation.queryOptions({
				input: { conversationId: args.conversationId },
			}).queryKey,
		})
	}
}

export function useEnterprisePrefilledFormBySalesLeadQuery(salesLeadId: number | null) {
	return useQuery<PreparedEnterpriseFormManagement | null>({
		...api.enterprisePrefilledForms.getBySalesLead.queryOptions({
			input: { salesLeadId: salesLeadId ?? 0 },
			enabled: Number.isInteger(salesLeadId) && Number(salesLeadId) > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useEnterprisePrefilledFormByConversationQuery(conversationId: string | null) {
	return useQuery<PreparedEnterpriseFormManagement | null>({
		...api.enterprisePrefilledForms.getByConversation.queryOptions({
			input: { conversationId: conversationId ?? "__none__" },
			enabled: Boolean(conversationId),
			staleTime: 15 * 1000,
		}),
	})
}

export function useEnterprisePrefilledFormByIdQuery(preparedFormId: string | null) {
	return useQuery<PreparedEnterpriseFormManagement>({
		...api.enterprisePrefilledForms.getById.queryOptions({
			input: { id: preparedFormId ?? "__none__" },
			enabled: Boolean(preparedFormId),
			staleTime: 15 * 1000,
		}),
	})
}

export function useCreateEnterprisePrefilledFormDraftMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreatePreparedEnterpriseFormInput) =>
			input.conversationId
				? enterprisePreparedFormsClient().enterprisePrefilledForms.createDraftForConversation(input)
				: input.salesLeadId
					? enterprisePreparedFormsClient().enterprisePrefilledForms.createDraft(input)
					: enterprisePreparedFormsClient().enterprisePrefilledForms.createStandaloneDraft(input),
		onSuccess: form => {
			invalidatePreparedFormQueries(queryClient, {
				salesLeadId: form.salesLeadId,
				conversationId: form.conversationId,
			})
		},
	})
}

export function useUpdateEnterprisePrefilledFormDraftMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdatePreparedEnterpriseFormInput) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.updateDraft(input),
		onSuccess: form => {
			invalidatePreparedFormQueries(queryClient, {
				salesLeadId: form.salesLeadId,
				conversationId: form.conversationId,
			})
		},
	})
}

export function useDeleteEnterprisePrefilledFormDraftMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DeletePreparedEnterpriseFormDraftInput) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.deleteDraft(input),
		onSuccess: () => {
			invalidatePreparedFormQueries(queryClient)
		},
	})
}

export function useCreateEnterprisePrefilledFormLinkMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreatePreparedEnterpriseLinkInput) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.createLink(input),
		onSuccess: () => {
			invalidatePreparedFormQueries(queryClient)
		},
	})
}

export function useRevokeEnterprisePrefilledFormLinkMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RevokePreparedEnterpriseLinkInput) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.revokeLink(input),
		onSuccess: () => {
			invalidatePreparedFormQueries(queryClient)
		},
	})
}

export function useResolveEnterprisePrefilledFormQuery(token: string) {
	return useQuery<PublicPreparedEnterpriseFormResolve>({
		...api.enterprisePrefilledForms.resolve.queryOptions({
			input: { token },
			enabled: token.trim().length >= 8,
			staleTime: 0,
			retry: false,
		}),
	})
}

export function useSubmitEnterprisePrefilledFormMutation() {
	return useMutation({
		mutationFn: async (input: PublicPreparedEnterpriseFormSubmit) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.submit(input),
	})
}

export function useUploadEnterprisePrefilledFormDocumentMutation() {
	return useMutation({
		mutationFn: async (input: PublicPreparedEnterpriseDocumentUpload) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.uploadDocument(input),
	})
}
