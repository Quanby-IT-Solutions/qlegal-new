"use client"

import type { Route } from "next"
import Link from "next/link"
import { Link04Icon, SecurityCheckFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	usePartnerConnectApproveMutation,
	usePartnerConnectAuthorizeQuery,
} from "@/features/partner-connect/api/partner-connect.hooks"

interface PartnerConnectConsentProps {
	clientId: string | null
	redirectUri: string | null
	state: string | null
}

const IDENTITY_LABEL: Record<string, string> = {
	verified: "Verified",
	pending: "Verification pending",
	unverified: "Not verified",
	rejected: "Verification failed",
	expired: "Verification expired",
}

const PERMISSIONS = [
	"Upload documents and create notarization requests for you",
	"See quotes and schedule sessions",
	"Send signing links and read the status of your notarizations",
	"Download your notarized documents",
]

function denyRedirect(redirectUri: string, state: string | null): string {
	const url = new URL(redirectUri)
	url.searchParams.set("error", "access_denied")
	if (state) url.searchParams.set("state", state)
	return url.toString()
}

function errorMessage(error: unknown): string {
	if (error && typeof error === "object" && "message" in error) {
		const message = (error as { message?: unknown }).message
		if (typeof message === "string" && message.trim()) return message
	}
	return "This connection request is invalid."
}

export function PartnerConnectConsent({
	clientId,
	redirectUri,
	state,
}: PartnerConnectConsentProps) {
	const input = clientId && redirectUri ? { clientId, redirectUri } : null
	const authorize = usePartnerConnectAuthorizeQuery(input)
	const approve = usePartnerConnectApproveMutation()

	if (!input) {
		return (
			<ConsentShell title="Invalid connection request">
				<CardContent>
					<p className="text-muted-foreground text-sm">
						The link you followed is missing <code>client_id</code> or <code>redirect_uri</code>.
						Return to the app you came from and try again.
					</p>
				</CardContent>
			</ConsentShell>
		)
	}

	if (authorize.isLoading) {
		return (
			<ConsentShell title="Checking connection request…">
				<CardContent>
					<p className="text-muted-foreground text-sm">One moment.</p>
				</CardContent>
			</ConsentShell>
		)
	}

	if (authorize.isError || !authorize.data) {
		return (
			<ConsentShell title="Cannot connect this app">
				<CardContent>
					<p className="text-destructive text-sm">{errorMessage(authorize.error)}</p>
				</CardContent>
			</ConsentShell>
		)
	}

	const data = authorize.data
	const identityVerified = data.user.identityStatus === "verified"

	async function onApprove() {
		const result = await approve.mutateAsync({
			clientId: data.clientId,
			redirectUri: data.redirectUri,
			state: state ?? undefined,
		})
		window.location.assign(result.redirectTo)
	}

	return (
		<ConsentShell
			title={`Connect ${data.partnerName} to ${brand.shortName}`}
			description={
				data.alreadyLinked
					? `${data.partnerName} is already connected. Approving again issues it a new access token.`
					: `${data.partnerName} is asking to use your ${brand.shortName} account for notarization.`
			}
		>
			<CardContent className="space-y-5">
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
					<div className="min-w-0">
						<p className="truncate text-sm font-semibold">{data.user.name}</p>
						<p className="text-muted-foreground truncate text-xs">{data.user.email}</p>
					</div>
					<Badge variant={identityVerified ? "default" : "secondary"}>
						{IDENTITY_LABEL[data.user.identityStatus] ?? data.user.identityStatus}
					</Badge>
				</div>

				{!identityVerified ? (
					<p className="text-muted-foreground text-sm">
						You can connect now, but notarization needs verified identity (KYC and liveness).{" "}
						<Link href={"/profile?focus=kyc" as Route} className="text-primary underline">
							Complete verification
						</Link>
						.
					</p>
				) : null}

				<div className="space-y-2">
					<p className="text-sm font-medium">{data.partnerName} will be able to:</p>
					<ul className="space-y-1.5">
						{PERMISSIONS.map(permission => (
							<li key={permission} className="flex items-start gap-2 text-sm">
								<HugeiconsIcon
									icon={SecurityCheckFreeIcons}
									className="text-primary mt-0.5 size-4 shrink-0"
									strokeWidth={2}
								/>
								<span>{permission}</span>
							</li>
						))}
					</ul>
					<p className="text-muted-foreground text-xs">
						It cannot change your password, profile, or security settings. You can disconnect it
						anytime in Settings → Security.
					</p>
				</div>

				{approve.isError ? (
					<p className="text-destructive text-sm">{errorMessage(approve.error)}</p>
				) : null}
			</CardContent>
			<CardFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				<Button
					variant="outline"
					disabled={approve.isPending}
					onClick={() => window.location.assign(denyRedirect(data.redirectUri, state))}
				>
					Cancel
				</Button>
				<Button disabled={approve.isPending || approve.isSuccess} onClick={onApprove}>
					{approve.isPending || approve.isSuccess ? "Connecting…" : "Approve"}
				</Button>
			</CardFooter>
		</ConsentShell>
	)
}

function ConsentShell({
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
				<CardTitle className="flex items-center gap-2">
					<HugeiconsIcon icon={Link04Icon} className="size-5" strokeWidth={2} />
					{title}
				</CardTitle>
				{description ? <CardDescription>{description}</CardDescription> : null}
			</CardHeader>
			{children}
		</Card>
	)
}
