"use client"

import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	usePartnerConnectLinksQuery,
	useRevokePartnerConnectLinkMutation,
} from "@/features/partner-connect/api/partner-connect.hooks"
import { DmsConnectionsCard } from "@/features/partner-connect/components/dms-connections-card"

function formatDate(iso: string | null): string {
	if (!iso) return "Never"
	return new Date(iso).toLocaleString()
}

export function ConnectedAppsCard() {
	const links = usePartnerConnectLinksQuery()
	const revoke = useRevokePartnerConnectLinkMutation()
	const items = links.data?.items ?? []

	async function onRevoke(id: string, partnerName: string) {
		try {
			await revoke.mutateAsync({ id })
			toast.success(`${partnerName} disconnected`)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not disconnect app")
		}
	}

	return (
		<div className="space-y-4">
			<DmsConnectionsCard />
			<Card>
				<CardHeader>
					<CardTitle>Connected apps</CardTitle>
					<CardDescription>
						Document management systems you allowed to notarize documents with your{" "}
						{brand.shortName} account.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3">
					{links.isLoading ? <p className="text-muted-foreground text-sm">Loading…</p> : null}
					{links.isError ? (
						<p className="text-destructive text-sm">Could not load connected apps.</p>
					) : null}
					{!links.isLoading && !links.isError && items.length === 0 ? (
						<p className="text-muted-foreground text-sm">No apps are connected.</p>
					) : null}
					{items.map(link => (
						<div
							key={link.id}
							className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
						>
							<div className="min-w-0 space-y-0.5">
								<p className="truncate text-sm font-semibold">{link.partnerName}</p>
								<p className="text-muted-foreground text-xs">
									Connected {formatDate(link.linkedAt)} · Last used {formatDate(link.lastUsedAt)}
								</p>
							</div>
							<Button
								variant="outline"
								size="sm"
								disabled={revoke.isPending}
								onClick={() => onRevoke(link.id, link.partnerName)}
							>
								Disconnect
							</Button>
						</div>
					))}
				</CardContent>
			</Card>
		</div>
	)
}
