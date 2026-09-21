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
	salesLeadId: number
	values?: PreparedEnterpriseFormValues
	editableFieldKeys?: EnterprisePreparedEditableFieldKey[]
}

export interface UpdatePreparedEnterpriseFormInput {
	id: string
	values?: PreparedEnterpriseFormValues
	editableFieldKeys?: EnterprisePreparedEditableFieldKey[]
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
		updateDraft: (
			input: UpdatePreparedEnterpriseFormInput
		) => Promise<PreparedEnterpriseFormManagement>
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
	salesLeadId?: number
) {
	void queryClient.invalidateQueries({
		queryKey: api.enterprisePrefilledForms.getBySalesLead.key(),
	})
	if (api.admin?.getSalesLead?.key) {
		void queryClient.invalidateQueries({ queryKey: api.admin.getSalesLead.key() })
	}
	if (api.admin?.listSalesLeads?.key) {
		void queryClient.invalidateQueries({ queryKey: api.admin.listSalesLeads.key() })
	}
	if (salesLeadId) {
		void queryClient.invalidateQueries({
			queryKey: api.enterprisePrefilledForms.getBySalesLead.queryOptions({
				input: { salesLeadId },
			}).queryKey,
		})
	}
}

export function useEnterprisePrefilledFormBySalesLeadQuery(salesLeadId: number) {
	return useQuery<PreparedEnterpriseFormManagement | null>({
		...api.enterprisePrefilledForms.getBySalesLead.queryOptions({
			input: { salesLeadId },
			enabled: Number.isInteger(salesLeadId) && salesLeadId > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useCreateEnterprisePrefilledFormDraftMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreatePreparedEnterpriseFormInput) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.createDraft(input),
		onSuccess: form => {
			invalidatePreparedFormQueries(queryClient, form.salesLeadId)
		},
	})
}

export function useUpdateEnterprisePrefilledFormDraftMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdatePreparedEnterpriseFormInput) =>
			enterprisePreparedFormsClient().enterprisePrefilledForms.updateDraft(input),
		onSuccess: form => {
			invalidatePreparedFormQueries(queryClient, form.salesLeadId)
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
