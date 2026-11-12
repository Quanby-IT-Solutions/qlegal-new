"use client"

import { useEffect, useState } from "react"
import Link from "next/link"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	useApproveDmsLink,
	useDmsLinkConsent,
	useRejectDmsLink,
} from "@/features/partner-connect/api/partner-linking.hooks"

export function DmsLinkConsent({ requestId }: { requestId: string }) {
	const request = useDmsLinkConsent(requestId)
	const approve = useApproveDmsLink()
	const reject = useRejectDmsLink()
	const [expired, setExpired] = useState(false)
	const codeExpiresAt = approve.data?.expiresAt
	useEffect(() => {
		if (!codeExpiresAt) return
		const timer = setTimeout(
			() => setExpired(true),
			Math.max(0, Date.parse(codeExpiresAt) - Date.now())
		)
		return () => clearTimeout(timer)
	}, [codeExpiresAt])

	async function onApprove() {
		try {
			await approve.mutateAsync({ id: requestId })
			setExpired(false)
		} catch {
			/* Render mutation error below. */
		}
	}
	async function onReject() {
		try {
			await reject.mutateAsync({ id: requestId })
			approve.reset()
		} catch {
			/* Render mutation error below. */
		}
	}
	const data = request.data
	const active = data && ["pending", "approved"].includes(data.status)
	const code = !expired && active && !request.isError ? approve.data?.code : undefined
	const busy = approve.isPending || reject.isPending
	const error = approve.error ?? reject.error

	return (
		<Card className="w-full max-w-lg">
			<CardHeader>
				<CardTitle>Connect your {brand.shortName} account</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{request.isLoading ? <p role="status">Checking the connection request…</p> : null}
				{request.isError ? (
					<p role="alert">
						This request is unavailable for your account. Sign in with the intended account or ask
						DMS for a new request.
					</p>
				) : null}
				{data && !request.isError ? (
					<>
						<p>
							<strong>{data.partnerName}</strong> wants to connect this DMS account:
						</p>
						<div className="space-y-1 break-words rounded-md border p-3">
							<p className="font-medium">{data.externalUserName}</p>
							<p>{data.externalUserEmail}</p>
							<p className="text-muted-foreground text-sm">
								Organization: {data.externalOrganizationId}
							</p>
							<p className="text-muted-foreground text-xs">
								Account details supplied by {data.partnerName}.
							</p>
						</div>
						<p>
							Link to <strong>{data.nphUser.name}</strong> ({data.nphUser.email}).
						</p>
						<p className="text-muted-foreground text-sm">
							This lets DMS see your connected account identity and connection status. Document
							transfer is not authorized. You can disconnect in Settings → Security.
						</p>
						{data.status === "confirmed" ? (
							<p role="status">Your account is connected. You can return to DMS.</p>
						) : null}
						{data.status === "rejected" ? (
							<p role="status">You rejected this connection request.</p>
						) : null}
						{["expired", "locked"].includes(data.status) ? (
							<p role="status">
								This request can no longer be confirmed. Ask DMS to create a new one.
							</p>
						) : null}
						{code ? (
							<div className="space-y-2 rounded-md border p-4" role="status">
								<p>Give this code only to the DMS Superadmin handling this request.</p>
								<output
									aria-label="Linking code"
									className="block font-mono text-2xl tracking-widest"
								>
									{code}
								</output>
								<p className="text-muted-foreground text-sm">
									Expires {new Date(codeExpiresAt!).toLocaleTimeString()}. Keep this page open until
									DMS confirms.
								</p>
							</div>
						) : null}
						{active && data.status === "approved" && !code ? (
							<p>
								The code is unavailable or expired. Generate a replacement below; the previous code
								will stop working.
							</p>
						) : null}
					</>
				) : null}
				{error ? (
					<p role="alert" className="text-destructive text-sm">
						{error.message}
					</p>
				) : null}
			</CardContent>
			<CardFooter className="flex flex-wrap justify-end gap-2">
				{active && !request.isError ? (
					<>
						<Button variant="outline" disabled={busy} onClick={onReject}>
							Reject
						</Button>
						{!code ? (
							<Button disabled={busy} onClick={onApprove}>
								{approve.isPending
									? "Generating code…"
									: data.status === "approved"
										? "Generate replacement code"
										: "Approve and get code"}
							</Button>
						) : null}
					</>
				) : (
					<Link href="/profile" className="text-primary underline">
						Return to your account
					</Link>
				)}
			</CardFooter>
		</Card>
	)
}
