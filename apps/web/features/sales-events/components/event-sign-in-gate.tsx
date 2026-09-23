"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { authClient } from "@/services/better-auth/auth-client"
import {
	usePublicSalesEventResolveQuery,
	usePublicSalesEventSignInMutation,
} from "@/features/sales-events/api/sales-events.hooks"
import { env } from "@/env"

function signInHref(token: string): Route<string> {
	const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	const returnPath = `/event/${encodeURIComponent(token)}`
	return `${appUrl}/login?intent=signin&redirect=${encodeURIComponent(returnPath)}` as Route<string>
}

function unavailableMessage(error: unknown): string {
	const message = error instanceof Error ? error.message.toLowerCase() : ""
	if (message.includes("expired")) return "This event QR has expired."
	return "This event QR is no longer available."
}

export function EventSignInGate({ token }: { token: string }) {
	const router = useRouter()
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const isAuthenticated = Boolean(session?.user)
	const resolveQ = usePublicSalesEventResolveQuery(token, isAuthenticated)
	const signIn = usePublicSalesEventSignInMutation()
	const attemptedTokenRef = React.useRef<string | null>(null)
	const [recordError, setRecordError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (sessionPending || isAuthenticated) return
		router.replace(signInHref(token))
	}, [isAuthenticated, router, sessionPending, token])

	React.useEffect(() => {
		if (
			!resolveQ.data ||
			sessionPending ||
			!isAuthenticated ||
			attemptedTokenRef.current === token
		) {
			return
		}
		attemptedTokenRef.current = token
		setRecordError(null)
		void signIn
			.mutateAsync({ token })
			.then(response => {
				router.replace(
					`/dashboard?eventSignIn=${response.alreadySignedIn ? "already-recorded" : "recorded"}` as Route
				)
			})
			.catch(error => {
				setRecordError(error instanceof Error ? error.message : "Could not record attendance.")
			})
	}, [isAuthenticated, resolveQ.data, router, sessionPending, signIn, token])

	if (sessionPending || !isAuthenticated) {
		return (
			<GateShell title="Redirecting to sign in" description="Checking your sign-in status..." />
		)
	}

	if (resolveQ.isPending) {
		return <GateShell title="Loading event" description="Checking this QR code..." />
	}

	if (resolveQ.isError || !resolveQ.data) {
		return <GateShell title="QR unavailable" description={unavailableMessage(resolveQ.error)} />
	}

	const event = resolveQ.data

	if (recordError) {
		return (
			<GateShell title={event.eventName} description="We could not record this event sign-in.">
				<p role="alert" className="text-destructive text-sm">
					{recordError}
				</p>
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
