"use client"

import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	useDmsConnections,
	useRevokeDmsConnection,
} from "@/features/partner-connect/api/partner-linking.hooks"

export function DmsConnectionsCard() {
	const connections = useDmsConnections()
	const revoke = useRevokeDmsConnection()
	async function disconnect(id: string) {
		try {
			await revoke.mutateAsync({ id })
			toast.success("DMS account disconnected")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not disconnect")
		}
	}
	return (
		<Card>
			<CardHeader>
				<CardTitle>DMS account connections</CardTitle>
				<CardDescription>
					Accounts linked with your approval. These connections allow identity and connection-status
					access. Document uploads require your separate approval.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{connections.isLoading ? <p role="status">Loading connections…</p> : null}
				{connections.isError ? <p role="alert">Could not load DMS connections.</p> : null}
				{connections.data?.items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No DMS accounts are connected.</p>
				) : null}
				{connections.data?.items.map((item) => (
					<div
						key={item.id}
						className="flex flex-col justify-between gap-3 rounded-md border p-3 sm:flex-row sm:items-center"
					>
						<div className="min-w-0 space-y-1 break-words">
							<p className="font-medium">
								{item.partnerName} · {item.externalUserName}
							</p>
							<p className="text-sm">{item.externalUserEmail}</p>
							<p className="text-muted-foreground text-xs">
								Organization: {item.externalOrganizationId}
							</p>
							<p className="text-muted-foreground text-xs">
								Connected {new Date(item.linkedAt).toLocaleString()} ·{" "}
								{item.status === "connected" ? "Connected" : "Unavailable"}
							</p>
						</div>
						<Button
							variant="outline"
							nativeButton={false}
							render={<a href={"/connect/dms-documents/" + encodeURIComponent(item.id)} />}
						>
							{item.capabilities.includes("documents:stage")
								? "Manage upload permission"
								: "Allow document uploads"}
						</Button>
						<Button
							variant="outline"
							disabled={revoke.isPending}
							onClick={() => disconnect(item.id)}
						>
							Disconnect
						</Button>
					</div>
				))}
			</CardContent>
		</Card>
	)
}
