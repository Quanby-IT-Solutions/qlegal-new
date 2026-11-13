"use client"

import { useState } from "react"
import type { ContractRouterClient } from "@orpc/contract"
import { useMutation, useQuery } from "@tanstack/react-query"

import type { v1Contract } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { orpcClient } from "@/services/orpc/client"

const api = orpcClient as unknown as ContractRouterClient<
	Pick<typeof v1Contract, "partnerLinkConsent">
>
export function DmsDocumentConsent({ id }: { id: string }) {
	const [error, setError] = useState("")
	const query = useQuery({
		queryKey: ["dms-document-consent", id],
		queryFn: () => api.partnerLinkConsent.getConnection({ id }),
		retry: false,
	})
	const grant = useMutation({
		mutationFn: (enabled: boolean) => api.partnerLinkConsent.documentConsent({ id, enabled }),
		onSuccess: () => query.refetch(),
		onError: (error: Error) => setError(error.message),
	})
	const item = query.data
	const allowed = item?.capabilities.includes("documents:stage")
	return (
		<main className="mx-auto max-w-xl p-6">
			<Card>
				<CardHeader>
					<CardTitle>Allow RMS document uploads</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					{query.isLoading ? <p>Loading your connection…</p> : null}
					{query.isError ? (
						<p role="alert">Sign in to the Qlegal account that owns this connection.</p>
					) : null}
					{item ? (
						<>
							<p>
								<strong>{item.externalUserName}</strong> ({item.externalUserEmail}) from{" "}
								{item.partnerName} requests permission to send PDFs to your Qlegal account.
							</p>
							<p>
								This allows PDF uploads and progress tracking. You still choose the notary and
								complete document details in Qlegal. Your existing account connection stays in
								place.
							</p>
							<p>Organization: {item.externalOrganizationId}</p>
							<p>
								Qlegal account: {item.nphUser.name} ({item.nphUser.email})
							</p>
							{allowed ? (
								<>
									<p role="status">
										Document uploads are allowed. Return to RMS and refresh the confirmation.
									</p>
									<Button
										variant="outline"
										disabled={grant.isPending}
										onClick={() => grant.mutate(false)}
									>
										Revoke upload permission
									</Button>
								</>
							) : (
								<Button
									disabled={grant.isPending || item.status !== "connected"}
									onClick={() => grant.mutate(true)}
								>
									{grant.isPending ? "Saving…" : "Allow document uploads"}
								</Button>
							)}
						</>
					) : null}
					{error ? <p role="alert">{error}</p> : null}
				</CardContent>
			</Card>
		</main>
	)
}
