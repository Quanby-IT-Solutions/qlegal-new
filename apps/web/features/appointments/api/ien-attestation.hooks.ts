import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { IenAttestationRole, NotarialAttestationActType } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import type {
	AttestationTemplateKey,
	AttestationTemplateReadiness,
	ListAttestationTemplatesResponse,
} from "@/features/appointments/lib/attestation-template-readiness"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useListQuicksignIenAttestationsQuery(
	projectId: string | null,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.quicksign.listIenAttestations.queryOptions({
			input: { id: projectId ?? "__skip__" },
		}),
		enabled: Boolean(projectId) && (options?.enabled ?? true),
		staleTime: 10 * 1000,
	})
}

export function useRecordQuicksignIenAttestationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			role: "enp"
			acknowledged: true
			notarizationType?: string
		}) => (orpcClient as any).quicksign.recordIenAttestation(input),
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listIenAttestations.key({ input: { id: variables.id } }),
			})
		},
	})
}

export function useListAppointmentIenAttestationsQuery(
	appointmentId: string | null,
	documentFileId: string | null,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.appointment.listIenAttestations.queryOptions({
			input: {
				id: appointmentId ?? "__skip__",
				documentFileId: documentFileId ?? "__skip__",
			},
		}),
		enabled: Boolean(appointmentId && documentFileId) && (options?.enabled ?? true),
		staleTime: 10 * 1000,
	})
}

export function useRecordAppointmentIenAttestationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			documentFileId: string
			role: IenAttestationRole
			acknowledged: true
		}) => (orpcClient as any).appointment.recordIenAttestation(input),
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listIenAttestations.key({
					input: { id: variables.id, documentFileId: variables.documentFileId },
				}),
			})
		},
	})
}

export function useResolveIenSignUrlMutation() {
	return useMutation({
		mutationFn: async (input: { id: string; documentFileId: string; role: IenAttestationRole }) =>
			(orpcClient as any).appointment.resolveIenSignUrl(input),
	})
}

function ienAttestationTemplateApi(): any {
	return api.ienAttestation ?? null
}

export function useIenAttestationTemplatesQuery(options?: { enabled?: boolean }) {
	const routes = ienAttestationTemplateApi()
	const hasRoute = Boolean(routes?.listTemplates)
	return useQuery({
		queryKey: ["ienAttestation", "listTemplates"] as const,
		queryFn: async () => {
			const client = requireIenAttestationTemplateClient()
			return client.listTemplates({}) as Promise<ListAttestationTemplatesResponse>
		},
		enabled: (options?.enabled ?? true) && hasRoute,
		staleTime: 15 * 1000,
	})
}

export function useIenAttestationTemplateReadinessQuery(
	input: {
		appointmentId?: string | null
		notarizationTypes?: NotarialAttestationActType[]
		sessionMode?: AttestationTemplateKey["sessionMode"]
		signingMode?: AttestationTemplateKey["signingMode"]
	},
	options?: { enabled?: boolean }
) {
	const routes = ienAttestationTemplateApi()
	const appointmentId = input.appointmentId?.trim() || undefined
	const notarizationTypes = input.notarizationTypes?.length ? input.notarizationTypes : undefined
	const queryInput = {
		...(appointmentId ? { appointmentId } : {}),
		...(notarizationTypes ? { notarizationTypes } : {}),
		...(input.sessionMode ? { sessionMode: input.sessionMode } : {}),
		...(input.signingMode ? { signingMode: input.signingMode } : {}),
	}
	const hasRoute = Boolean(routes?.templateReadiness)
	return useQuery({
		queryKey: ["ienAttestation", "templateReadiness", queryInput] as const,
		queryFn: async () => {
			const client = requireIenAttestationTemplateClient()
			return client.templateReadiness(queryInput) as Promise<AttestationTemplateReadiness>
		},
		enabled:
			(options?.enabled ?? true) && hasRoute && Boolean(appointmentId || notarizationTypes),
		staleTime: 10 * 1000,
	})
}

async function invalidateAttestationTemplateQueries(
	queryClient: ReturnType<typeof useQueryClient>
) {
	await Promise.all([
		queryClient.invalidateQueries({ queryKey: ["ienAttestation"] }),
		queryClient.invalidateQueries({ queryKey: ["ienAttestation", "listTemplates"] }),
		queryClient.invalidateQueries({ queryKey: ["ienAttestation", "templateReadiness"] }),
	])
}

function requireIenAttestationTemplateClient() {
	const client = (orpcClient as any).ienAttestation
	if (!client) {
		throw new Error("Attestation template API is not available yet.")
	}
	return client
}

export function useUpsertIenAttestationTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AttestationTemplateKey & { content: string }) =>
			requireIenAttestationTemplateClient().upsertTemplate(input) as Promise<
				AttestationTemplateKey & { content: string }
			>,
		onSuccess: async () => {
			await invalidateAttestationTemplateQueries(queryClient)
		},
	})
}

export function useResetIenAttestationTemplateMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AttestationTemplateKey) =>
			requireIenAttestationTemplateClient().resetTemplate(input) as Promise<
				ListAttestationTemplatesResponse["templates"][number]
			>,
		onSuccess: async () => {
			await invalidateAttestationTemplateQueries(queryClient)
		},
	})
}

export function asAttestationTemplateReadiness(
	data: unknown
): AttestationTemplateReadiness | undefined {
	if (!data || typeof data !== "object") return undefined
	const row = data as Partial<AttestationTemplateReadiness>
	if (typeof row.ready !== "boolean" || !Array.isArray(row.missing)) return undefined
	return row as AttestationTemplateReadiness
}

export function asAttestationTemplateList(data: unknown): ListAttestationTemplatesResponse {
	if (!data || typeof data !== "object") return { templates: [] }
	const templates = (data as ListAttestationTemplatesResponse).templates
	return { templates: Array.isArray(templates) ? templates : [] }
}
