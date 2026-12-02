import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CorrectSessionGuestInviteEmailInput,
	CorrectSessionGuestInviteEmailResult,
	HybridSignerSetup,
	InviteSessionGuestInput,
	LobbyCheckResult,
	SaveHybridSignerSetupInput,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useLobbyCheckQuery(input: {
	appointmentId: string
	guestInviteToken?: string
	enabled?: boolean
}) {
	return useQuery<LobbyCheckResult>({
		...api.session.lobbyCheck.queryOptions({
			input: {
				appointmentId: input.appointmentId,
				guestInviteToken: input.guestInviteToken,
			},
		}),
		enabled: Boolean(input.appointmentId) && (input.enabled ?? true),
		staleTime: 10 * 1000,
		retry: false,
	})
}

export function useInviteSessionGuestMutation() {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (payload: InviteSessionGuestInput) =>
			(
				orpcClient as {
					session: { inviteSessionGuest: (p: InviteSessionGuestInput) => Promise<unknown> }
				}
			).session.inviteSessionGuest(payload),
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingSignerParticipants.key(),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingSignerParticipants.key({
					input: { meetingId: variables.appointmentId },
				}),
			})
		},
	})
}

export function useCorrectSessionGuestInviteEmailMutation() {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (payload: CorrectSessionGuestInviteEmailInput) =>
			(
				orpcClient as {
					session: {
						correctSessionGuestInviteEmail: (
							p: CorrectSessionGuestInviteEmailInput
						) => Promise<CorrectSessionGuestInviteEmailResult>
					}
				}
			).session.correctSessionGuestInviteEmail(payload),
		onSuccess: async (_data, variables) => {
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.session.listMeetingSignerParticipants.key(),
				}),
				queryClient.invalidateQueries({
					queryKey: api.session.listMeetingSignerParticipants.key({
						input: { meetingId: variables.appointmentId },
					}),
				}),
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
			])
		},
	})
}

export function useHybridSignerSetupQuery(appointmentId: string, enabled = true) {
	return useQuery<HybridSignerSetup>({
		...api.session.getHybridSignerSetup.queryOptions({ input: { appointmentId } }),
		enabled: Boolean(appointmentId) && enabled,
		retry: false,
	})
}

export function useSaveHybridSignerSetupMutation() {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (payload: SaveHybridSignerSetupInput) =>
			(
				orpcClient as {
					session: {
						saveHybridSignerSetup: (p: SaveHybridSignerSetupInput) => Promise<HybridSignerSetup>
					}
				}
			).session.saveHybridSignerSetup(payload),
		onSuccess: async (data, variables) => {
			queryClient.setQueryData(
				api.session.getHybridSignerSetup.queryKey({
					input: { appointmentId: variables.appointmentId },
				}),
				data
			)
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({
					queryKey: api.session.listMeetingSignerParticipants.key(),
				}),
			])
		},
	})
}

export function useIssueGuestJoinTokenMutation() {
	return useMutation({
		mutationFn: async (input: { appointmentId: string; guestInviteToken?: string }) =>
			(
				orpcClient as {
					session: {
						issueGuestJoinToken: (p: {
							appointmentId: string
							guestInviteToken?: string
						}) => Promise<unknown>
					}
				}
			).session.issueGuestJoinToken({
				appointmentId: input.appointmentId,
				...(input.guestInviteToken?.trim()
					? { guestInviteToken: input.guestInviteToken.trim() }
					: {}),
			}),
	})
}

export function lobbyCheckErrorMessage(result: LobbyCheckResult | undefined): string | null {
	if (!result || result.kind === "ok") return null
	switch (result.kind) {
		case "unauthenticated":
			return "Sign in to continue."
		case "not_found":
			return "This session could not be found."
		case "forbidden":
			return "You do not have access to this session."
		case "wrong_status":
			return "This session is not active yet. Open this link again when the notary starts the meeting at the scheduled time."
		case "signer_slot_not_open":
			return "It is not your signing time yet. Open this link again at your scheduled time."
		case "session_ended":
			return "This session has ended."
		case "identity_required":
			return "detail" in result ? result.detail : "Complete identity verification before joining."
		case "guest_invite_invalid":
			return "This invite link is invalid. Ask the notary for a new link."
		case "guest_invite_expired":
			return "This invite link has expired. Ask the notary for a new link."
		case "guest_invite_wrong_account":
			return result.invitedEmailMasked
				? `This invite is for ${result.invitedEmailMasked}. Sign out, then continue with that email to join.`
				: "This invite was sent to a different email address. Sign out, then continue with the invited email to join."
		case "guest_invite_bound_to_other_account":
			return result.invitedEmailMasked
				? `The invite for ${result.invitedEmailMasked} has already been accepted by another account. Ask the notary to send a new invite.`
				: "This invite has already been accepted by another account. Ask the notary to send a new invite."
		case "notarization_unavailable":
			return result.detail
		default:
			return "Unable to join this session."
	}
}
