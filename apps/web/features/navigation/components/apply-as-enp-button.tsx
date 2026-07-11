"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { useBootstrapRoleMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

/**
 * Header CTA that starts (or resumes) the ENP onboarding flow. Non-ENP users have
 * no ENP profile yet, so we must bootstrap the role before `/onboarding` will render
 * instead of redirecting back to the dashboard.
 */
export function ApplyAsEnpButton({ profile }: { profile: UserProfile | null | undefined }) {
	const router = useRouter()
	const bootstrap = useBootstrapRoleMutation()

	const inProgress = Boolean(profile?.hasEnpProfile && shouldRedirectToOnboarding(profile))

	const start = () => {
		const run = inProgress ? Promise.resolve() : bootstrap.mutateAsync({ role: "enp" })
		void run
			.then(() => router.push("/onboarding"))
			.catch(e => {
				const msg =
					e && typeof e === "object" && "message" in e && typeof e.message === "string"
						? e.message
						: "Could not start ENP setup. Try again."
				toast.error(msg)
			})
	}

	return (
		<button
			type="button"
			id={tourAnchors.enpApplyBtn}
			onClick={start}
			disabled={bootstrap.isPending}
			className="bg-primary text-primary-foreground hover:bg-primary/90 hidden h-8 items-center justify-center rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-70 sm:inline-flex"
		>
			{bootstrap.isPending ? "Starting…" : inProgress ? "Continue ENP setup" : "Apply as ENP"}
		</button>
	)
}
