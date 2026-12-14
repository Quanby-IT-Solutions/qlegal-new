"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import {
	IDENTITY_DUPLICATE_BLOCKED_TITLE,
	identityCustomerNotice,
} from "@/features/kyc/lib/identity-reverification-copy"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC query key inference gap
const api = orpc as any

/**
 * Applies identity decisions pushed by the server (`identity:updated`) on every page: refreshes the
 * cached profile and session, and tells the user when a pending verification is decided.
 */
export function IdentityRealtimeSync() {
	const queryClient = useQueryClient()

	React.useEffect(() => {
		return subscribeQlegalEvent("identity:updated", () => {
			const meOptions = api.authProfile.me.queryOptions({ staleTime: 0 }) as {
				queryKey: unknown[]
			}
			const bootstrapKey = api.authProfile.bootstrap.queryOptions({}).queryKey as unknown[]
			const previousStatus =
				queryClient.getQueryData<UserProfile>(meOptions.queryKey)?.identityStatus ??
				queryClient.getQueryData<SessionBootstrap>(bootstrapKey)?.identityStatus

			void queryClient.invalidateQueries({ queryKey: bootstrapKey })
			void queryClient
				.fetchQuery<UserProfile>(meOptions)
				.then(profile => {
					const notice = identityCustomerNotice(profile)
					if (
						profile.identityStatus === "pending" &&
						profile.identityPendingKind === "manual_review" &&
						previousStatus !== "pending" &&
						notice
					) {
						toast.message("Identity verification under review", { description: notice.text })
						return
					}
					if (previousStatus !== "pending" || profile.identityStatus === "pending") return
					if (profile.identityStatus === "verified") {
						toast.success("Identity verified", {
							description: "Your identity verification was approved.",
						})
					} else if (isIdentityBlockedAsDuplicate(profile) || notice?.kind === "duplicate") {
						toast.error(IDENTITY_DUPLICATE_BLOCKED_TITLE, {
							description: notice?.text,
						})
					} else if (profile.identityStatus === "rejected") {
						toast.error("Identity verification declined", {
							description: notice?.text,
						})
					}
				})
				.catch(() => undefined)
		})
	}, [queryClient])

	return null
}
