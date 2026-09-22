"use client"

import * as React from "react"
import type { Route } from "next"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { authClient } from "@/services/better-auth/auth-client"
import {
	usePublicSalesEventResolveQuery,
	usePublicSalesEventSignInMutation,
} from "@/features/sales-events/api/sales-events.hooks"

const SIGN_IN_BASE_URL = "https://stg-qlegal.quanbyit.com/login?intent=signin"

function signInHref(token: string): Route<string> {
	const returnPath = `/event/${encodeURIComponent(token)}`
	return `${SIGN_IN_BASE_URL}&redirect=${encodeURIComponent(returnPath)}` as Route<string>
}

function formatDate(value: Date | string | null): string {
	if (!value) return "Not scheduled"
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return "Not scheduled"
	return new Intl.DateTimeFormat("en", {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

function unavailableMessage(error: unknown): string {
	const message = error instanceof Error ? error.message.toLowerCase() : ""
	if (message.includes("expired")) return "This event QR has expired."
	return "This event QR is no longer available."
}

export function EventSignInGate({ token }: { token: string }) {
	const resolveQ = usePublicSalesEventResolveQuery(token)
	const signIn = usePublicSalesEventSignInMutation()
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const attemptedTokenRef = React.useRef<string | null>(null)
	const [result, setResult] = React.useState<{
		eventName: string
		signedInAt: Date | string
		alreadySignedIn: boolean
	} | null>(null)
	const [recordError, setRecordError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!resolveQ.data || sessionPending || !session?.user || attemptedTokenRef.current === token) {
			return
		}
		attemptedTokenRef.current = token
		setRecordError(null)
		void signIn
			.mutateAsync({ token })
			.then(response => {
				setResult({
					eventName: response.eventName,
					signedInAt: response.signedInAt,
					alreadySignedIn: response.alreadySignedIn,
				})
			})
			.catch(error => {
				setRecordError(error instanceof Error ? error.message : "Could not record attendance.")
			})
	}, [resolveQ.data, session?.user, sessionPending, signIn, token])

	if (resolveQ.isPending) {
		return <GateShell title="Loading event" description="Checking this QR code..." />
	}

	if (resolveQ.isError || !resolveQ.data) {
		return <GateShell title="QR unavailable" description={unavailableMessage(resolveQ.error)} />
	}

	const event = resolveQ.data

	if (!session?.user) {
		return (
			<GateShell title={event.eventName} description={event.description || "Sign in to continue."}>
				<div className="space-y-3">
					<EventMetadata location={event.location} startsAt={event.startsAt} endsAt={event.endsAt} />
					<a className={buttonVariants()} href={signInHref(token)}>
						Sign in to record attendance
					</a>
				</div>
			</GateShell>
		)
	}

	if (recordError) {
		return (
			<GateShell title={event.eventName} description="We could not record this event sign-in.">
				<p role="alert" className="text-destructive text-sm">
					{recordError}
				</p>
			</GateShell>
		)
	}

	if (result) {
		return (
			<GateShell
				title={result.alreadySignedIn ? "Already signed in" : "Attendance recorded"}
				description={
					result.alreadySignedIn
						? "Your attendance was already counted for this event."
						: `You are signed in for ${result.eventName}.`
				}
			>
				<p className="text-muted-foreground text-sm">Recorded at {formatDate(result.signedInAt)}</p>
			</GateShell>
		)
	}

	return <GateShell title={event.eventName} description="Recording your attendance..." />
}

function GateShell({
	title,
	description,
	children,
}: {
	title: string
	description: string
	children?: React.ReactNode
}) {
	return (
		<main className="bg-muted/30 flex min-h-screen items-center justify-center px-4 py-10">
			<Card className="w-full max-w-md">
				<CardHeader className="text-center">
					<div className="mb-2 flex justify-center">
						<Badge variant="secondary">Event sign-in</Badge>
					</div>
					<CardTitle>
						<h1 className="text-xl font-semibold">{title}</h1>
					</CardTitle>
					<p className="text-muted-foreground text-sm">{description}</p>
				</CardHeader>
				{children ? <CardContent className="space-y-4 text-center">{children}</CardContent> : null}
			</Card>
		</main>
	)
}

function EventMetadata({
	location,
	startsAt,
	endsAt,
}: {
	location: string | null
	startsAt: Date | string | null
	endsAt: Date | string | null
}) {
	return (
		<div className="text-muted-foreground space-y-1 text-sm">
			<p>{location || "No location listed"}</p>
			<p>
				{formatDate(startsAt)} - {formatDate(endsAt)}
			</p>
		</div>
	)
}
