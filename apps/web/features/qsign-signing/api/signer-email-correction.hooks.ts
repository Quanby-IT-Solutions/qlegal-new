"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"

import type { ReassignSignerEmailInput, ReassignSignerEmailResult } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

/**
 * Correct one unsigned signer's email (QUA-716, calling QUA-713's procedure).
 *
 * On success the meeting roster is invalidated rather than patched: the server
 * also drops the old recipient's meeting request row and bumps the slot's
 * access generation, so a hand-written cache update would show a roster that
 * never existed.
 */
export function useReassignSignerEmailMutation(meeting?: {
	meetingId: string
	documentId: string
}) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: ReassignSignerEmailInput) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).qsignSigning.reassignSignerEmail(
				input
			) as Promise<ReassignSignerEmailResult>,
		onSuccess: () => {
			if (!meeting) return
			void queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({ input: meeting }),
			})
			void queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSignerAssignments.key({ input: meeting }),
			})
		},
	})
}
