"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"
import type {
	TicketingAttachment,
	TicketingComment,
	TicketingDetailResult,
	TicketingListResult,
	TicketingPriority,
	TicketingStatus,
	TicketingTicket,
} from "@/features/ticketing/lib/ticketing"
import { env } from "@/env"

// oRPC's generated OpenAPI client loses nested router inference in a few workspace builds.
// Keep the cast at this boundary so feature components remain fully typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const client = orpcClient as any

export interface TicketingTicketFields {
	title: string
	description: string
	priority: TicketingPriority
	category: string
	department?: string
	location?: string
	dueDate?: string
}

export interface TicketingAttachmentUploadFailure {
	name: string
	message: string
}

async function uploadFiles(path: string, files: File[]) {
	const apiBase = (
		env.NEXT_PUBLIC_TICKETING_UPLOAD_BASE_URL ?? env.NEXT_PUBLIC_API_BASE_URL
	).replace(/\/$/, "")
	const failures: TicketingAttachmentUploadFailure[] = []

	for (const file of files) {
		try {
			const body = new FormData()
			body.set("file", file)
			const response = await fetch(`${apiBase}/${path.replace(/^\/+/, "")}`, {
				method: "POST",
				credentials: "include",
				body,
			})
			if (!response.ok) {
				let message = `Could not upload ${file.name}.`
				try {
					const payload = (await response.json()) as {
						message?: string
						error?: { message?: string }
					}
					message = payload.error?.message ?? payload.message ?? message
				} catch {
					// Keep the filename-specific fallback for non-JSON proxy errors.
				}
				throw new Error(message)
			}
		} catch (error) {
			failures.push({
				name: file.name,
				message: error instanceof Error ? error.message : `Could not upload ${file.name}.`,
			})
		}
	}

	return failures
}

export function useUploadTicketingAttachmentsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async ({ ticketId, attachments }: { ticketId: string; attachments: File[] }) => ({
			attachmentFailures: await uploadFiles(
				`v1/ticketing/tickets/${encodeURIComponent(ticketId)}/attachments`,
				attachments
			),
		}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}

function ticketingNamespaceKey() {
	return api.ticketing.key()
}

export function useTicketingTicketsQuery() {
	return useQuery<TicketingListResult>({
		...api.ticketing.listTickets.queryOptions({ input: { limit: 100 } }),
		staleTime: 15_000,
		refetchInterval: 30_000,
		refetchOnWindowFocus: true,
	})
}

export function useTicketingTicketQuery(ticketId: string | null, enabled = true) {
	return useQuery<TicketingDetailResult>({
		...api.ticketing.getTicket.queryOptions({ input: { ticketId: ticketId ?? "" } }),
		enabled: enabled && Boolean(ticketId),
		staleTime: 10_000,
	})
}

export function useTicketingCommentsQuery(ticketId: string | null, enabled = true) {
	return useQuery<{ comments: TicketingComment[] }>({
		...api.ticketing.listComments.queryOptions({ input: { ticketId: ticketId ?? "" } }),
		enabled: enabled && Boolean(ticketId),
		staleTime: 5_000,
		refetchInterval: enabled && ticketId ? 15_000 : false,
	})
}

export function useResolveTicketingEditMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (ticketId: string) => {
			const [comments, details] = await Promise.all([
				queryClient.fetchQuery<{ comments: TicketingComment[] }>({
					...api.ticketing.listComments.queryOptions({ input: { ticketId } }),
					staleTime: 0,
				}),
				queryClient.fetchQuery<TicketingDetailResult>({
					...api.ticketing.getTicket.queryOptions({ input: { ticketId } }),
					staleTime: 0,
				}),
			])
			return { comments: comments.comments, ticket: details.ticket }
		},
	})
}

export function useTicketingAttachmentsQuery(ticketId: string | null, enabled = true) {
	return useQuery<{ attachments: TicketingAttachment[] }>({
		...api.ticketing.listTicketAttachments.queryOptions({ input: { ticketId: ticketId ?? "" } }),
		enabled: enabled && Boolean(ticketId),
		staleTime: 10_000,
	})
}

export function useTicketingCommentAttachmentsQuery(
	ticketId: string,
	commentId: string,
	enabled = true
) {
	return useQuery<{ attachments: TicketingAttachment[] }>({
		...api.ticketing.listCommentAttachments.queryOptions({ input: { ticketId, commentId } }),
		enabled: enabled && Boolean(ticketId && commentId),
		staleTime: 10_000,
	})
}

export function useCreateTicketingTicketMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: TicketingTicketFields & { attachments: File[] }) => {
			const { attachments, ...fields } = input
			const result = (await client.ticketing.createTicket(fields)) as {
				ticket: TicketingTicket
			}
			const attachmentFailures =
				attachments.length > 0
					? await uploadFiles(
							`v1/ticketing/tickets/${encodeURIComponent(result.ticket.id)}/attachments`,
							attachments
						)
					: []
			return { ...result, attachmentFailures }
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}

export function useUpdateTicketingTicketMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (
			input: Partial<TicketingTicketFields> & {
				ticketId: string
				status?: TicketingStatus
				priority?: TicketingPriority
			}
		) => client.ticketing.updateTicket(input) as Promise<{ ticket: TicketingTicket }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}

export function useDeleteTicketingTicketMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (ticketId: string) =>
			client.ticketing.deleteTicket({ ticketId }) as Promise<{ success: true }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}

export function useCreateTicketingCommentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			ticketId: string
			body: string
			parentCommentId?: string
			attachments: File[]
		}) => {
			const { attachments, ...payload } = input
			const result = (await client.ticketing.createComment(payload)) as {
				comment: TicketingComment
			}
			const attachmentFailures =
				attachments.length > 0
					? await uploadFiles(
							`v1/ticketing/tickets/${encodeURIComponent(input.ticketId)}/comments/${encodeURIComponent(result.comment.id)}/attachments`,
							attachments
						)
					: []
			return { ...result, attachmentFailures }
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}

export function useUpdateTicketingCommentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { ticketId: string; commentId: string; body: string }) =>
			client.ticketing.updateComment(input) as Promise<{ comment: TicketingComment }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}

export function useDeleteTicketingCommentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { ticketId: string; commentId: string }) =>
			client.ticketing.deleteComment(input) as Promise<{ success: true }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ticketingNamespaceKey() })
		},
	})
}
