"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import type { SignerAppearanceMode } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { authClient } from "@/services/better-auth/auth-client"
import {
	useChooseMyHybridAppearanceMutation,
	useMyHybridSignerChoiceQuery,
} from "@/features/appointments/api/session-guest.hooks"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

const OPTIONS: Array<{ value: SignerAppearanceMode; title: string; description: string }> = [
	{
		value: "in_person",
		title: "IEN — in person",
		description: "Sign in person at the notary's office. You'll get a signing link.",
	},
	{
		value: "remote",
		title: "REN — video",
		description: "Join the notary by video from anywhere. You'll get a meeting link.",
	},
]

function Loading({ label }: { label: string }) {
	return (
		<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
			<Spinner />
			{label}
		</div>
	)
}

export function HybridSignerChoice({ appointmentId }: { appointmentId: string }) {
	const router = useRouter()
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const choiceQ = useMyHybridSignerChoiceQuery(appointmentId, Boolean(userId))
	const chooseMut = useChooseMyHybridAppearanceMutation()
	const [selected, setSelected] = React.useState<SignerAppearanceMode | null>(null)

	const returnPath = `/appointments/${appointmentId}/signer-choice`
	React.useEffect(() => {
		if (sessionPending || userId) return
		savePostLoginRedirect(returnPath)
		router.replace(`/login?redirect=${encodeURIComponent(returnPath)}` as Route)
	}, [returnPath, router, sessionPending, userId])

	const choice = choiceQ.data
	React.useEffect(() => {
		if (choice?.appearanceMode) setSelected(choice.appearanceMode)
	}, [choice?.appearanceMode])

	if (sessionPending) return <Loading label="Loading…" />
	if (!userId) return <Loading label="Redirecting to sign in…" />
	if (choiceQ.isPending) return <Loading label="Loading…" />
	if (choiceQ.isError || !choice) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Could not open your invitation</CardTitle>
					<CardDescription>
						{getOrpcMutationErrorMessage(
							choiceQ.error,
							"Sign in with the email address the invitation was sent to."
						)}
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	const roleLabel = choice.role === "principal" ? "principal" : "witness"
	const busy = chooseMut.isPending
	const scheduledLabel = (() => {
		try {
			return format(parseISO(choice.scheduledAt), "MMM d, yyyy · h:mm a")
		} catch {
			return choice.scheduledAt
		}
	})()

	async function submit() {
		if (!selected) return
		try {
			await chooseMut.mutateAsync({ appointmentId, appearanceMode: selected })
			toast.success(
				selected === "in_person"
					? "Saved. Your signing link was emailed."
					: "Saved. Your meeting link was emailed."
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save your choice."))
		}
	}

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle className="text-base">Choose how you&apos;ll sign</CardTitle>
				<CardDescription>
					{choice.enpName} invited you as {roleLabel} for &ldquo;{choice.appointmentTitle}&rdquo;
					{HIDE_SCHEDULE_TIMES ? "." : ` on ${scheduledLabel}.`}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<fieldset className="space-y-2" disabled={!choice.editable || busy}>
					<legend className="sr-only">Appearance</legend>
					{OPTIONS.map(option => (
						<label
							key={option.value}
							className="has-[:checked]:border-primary flex cursor-pointer items-start gap-3 rounded-md border p-3"
						>
							<input
								type="radio"
								name="hybrid-appearance"
								value={option.value}
								checked={selected === option.value}
								onChange={() => setSelected(option.value)}
								className="mt-1"
							/>
							<span className="space-y-0.5">
								<span className="block text-sm font-medium">{option.title}</span>
								<span className="text-muted-foreground block text-xs">{option.description}</span>
							</span>
						</label>
					))}
				</fieldset>

				{choice.editable ? (
					<Button
						className="w-full"
						disabled={!selected || busy || selected === choice.appearanceMode}
						onClick={() => void submit()}
					>
						{busy && <Spinner className="mr-2" />}
						{choice.appearanceMode ? "Update my choice" : "Confirm"}
					</Button>
				) : (
					<p className="text-muted-foreground text-xs">
						Your choice is locked because the session has started.
					</p>
				)}

				{choice.link ? (
					<Button
						variant="outline"
						className="w-full"
						onClick={() => {
							if (choice.link) window.location.assign(choice.link)
						}}
					>
						{choice.appearanceMode === "in_person" ? "Open signing link" : "Open meeting link"}
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}
