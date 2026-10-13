"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { PartnerDocumentSessionMode, UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	usePartnerHandoffQuery,
	useSubmitPartnerHandoffMutation,
} from "@/features/partner-connect/api/partner-connect.hooks"

const AFTER_SUBMIT_ROUTE = "/book-appointments" as Route

const SESSION_OPTIONS: { value: PartnerDocumentSessionMode; label: string; hint: string }[] = [
	{ value: "remote", label: "Remote", hint: "Video session with a notary online" },
	{ value: "in_person", label: "In person", hint: "Visit the notary's office" },
]

function errorMessage(error: unknown, fallback: string): string {
	if (error && typeof error === "object" && "message" in error) {
		const message = (error as { message?: unknown }).message
		if (typeof message === "string" && message.trim()) return message
	}
	return fallback
}

function formatBytes(bytes: number): string {
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function PartnerHandoff({ token }: { token: string }) {
	const router = useRouter()
	const handoff = usePartnerHandoffQuery(token)
	const submit = useSubmitPartnerHandoffMutation()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const [sessionMode, setSessionMode] = React.useState<PartnerDocumentSessionMode | null>(null)
	const [kycDialogOpen, setKycDialogOpen] = React.useState(false)

	if (handoff.isLoading) {
		return (
			<HandoffShell title="Loading document…">
				<CardContent>
					<p className="text-muted-foreground text-sm">One moment.</p>
				</CardContent>
			</HandoffShell>
		)
	}

	if (handoff.isError || !handoff.data) {
		return (
			<HandoffShell title="Document not available">
				<CardContent>
					<p className="text-destructive text-sm">
						{errorMessage(handoff.error, "This link is invalid or was already used.")}
					</p>
				</CardContent>
			</HandoffShell>
		)
	}

	const data = handoff.data
	const selectedMode = sessionMode ?? data.sessionMode

	if (data.reviewRequestId) {
		return (
			<HandoffShell title="Already submitted" description={data.title}>
				<CardContent>
					<p className="text-muted-foreground text-sm">
						This document is already in your {brand.shortName} account. A notary will review it and
						contact you.
					</p>
				</CardContent>
				<CardFooter className="justify-end">
					<Button onClick={() => router.push(AFTER_SUBMIT_ROUTE)}>Go to my requests</Button>
				</CardFooter>
			</HandoffShell>
		)
	}

	if (data.expired) {
		return (
			<HandoffShell title="Link expired" description={data.title}>
				<CardContent>
					<p className="text-muted-foreground text-sm">
						Go back to {data.partnerName} and click Notarize again to get a new link.
					</p>
				</CardContent>
			</HandoffShell>
		)
	}

	async function doSubmit() {
		try {
			await submit.mutateAsync({ token, sessionMode: selectedMode })
			toast.success("Document sent. A certified notary will review it and contact you.")
			router.push(AFTER_SUBMIT_ROUTE)
		} catch (error) {
			toast.error(errorMessage(error, "Could not submit this document. Try again."))
		}
	}

	function onSubmit() {
		if (!isProfileKycVerified(profile?.identityStatus)) {
			setKycDialogOpen(true)
			return
		}
		void doSubmit()
	}

	const busy = submit.isPending || submit.isSuccess

	return (
		<HandoffShell
			title="Notarize this document"
			description={`Sent from ${data.partnerName}. Submit it to have a certified notary review and notarize it.`}
		>
			<CardContent className="space-y-5">
				<div className="flex items-center gap-3 rounded-md border p-3">
					<HugeiconsIcon icon={File01Icon} className="text-primary size-6 shrink-0" />
					<div className="min-w-0">
						<p className="truncate text-sm font-semibold">{data.title}</p>
						<p className="text-muted-foreground truncate text-xs">
							{data.fileName} · {formatBytes(data.sizeBytes)}
						</p>
					</div>
				</div>

				{data.note ? <p className="text-muted-foreground text-sm">{data.note}</p> : null}

				<fieldset className="space-y-2">
					<legend className="text-sm font-medium">How do you want to meet the notary?</legend>
					<div className="grid gap-2 sm:grid-cols-2">
						{SESSION_OPTIONS.map(option => (
							<label
								key={option.value}
								className="has-checked:border-primary has-checked:bg-primary/5 flex cursor-pointer items-start gap-2 rounded-md border p-3"
							>
								<input
									type="radio"
									name="sessionMode"
									value={option.value}
									checked={selectedMode === option.value}
									onChange={() => setSessionMode(option.value)}
									className="accent-primary mt-1"
								/>
								<span>
									<span className="block text-sm font-medium">{option.label}</span>
									<span className="text-muted-foreground block text-xs">{option.hint}</span>
								</span>
							</label>
						))}
					</div>
				</fieldset>

				<p className="text-muted-foreground text-xs">
					When it&apos;s notarized, the notarized copy is sent back to {data.partnerName}{" "}
					automatically. This link expires {new Date(data.expiresAt).toLocaleDateString()}.
				</p>
			</CardContent>
			<CardFooter className="justify-end">
				<Button disabled={busy || profileQ.isLoading} onClick={onSubmit}>
					{busy ? "Submitting…" : "Submit for notarization"}
				</Button>
			</CardFooter>

			{profile ? (
				<ProfileKycRequiredDialog
					open={kycDialogOpen}
					onOpenChange={setKycDialogOpen}
					profile={profile}
					context="booking"
					onVerified={() => {
						setKycDialogOpen(false)
						void doSubmit()
					}}
				/>
			) : null}
		</HandoffShell>
	)
}

function HandoffShell({
	title,
	description,
	children,
}: {
	title: string
	description?: string
	children: React.ReactNode
}) {
	return (
		<Card className="w-full max-w-lg">
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				{description ? <CardDescription>{description}</CardDescription> : null}
			</CardHeader>
			{children}
		</Card>
	)
}
