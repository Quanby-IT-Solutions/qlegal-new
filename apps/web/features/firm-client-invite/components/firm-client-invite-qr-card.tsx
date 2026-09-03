"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import { useFirmClientJoinLinkQuery } from "@/features/firm-client-invite/api/firm-client-invite.hooks"

export function FirmClientInviteQrCard({
	orgName,
	className,
}: {
	orgName: string
	className?: string
}) {
	const joinLinkQ = useFirmClientJoinLinkQuery(true)
	const inviteUrl = joinLinkQ.data?.inviteUrl ?? ""
	const displayName = joinLinkQ.data?.orgName ?? orgName

	async function copyInviteLink() {
		if (!inviteUrl) return
		try {
			await navigator.clipboard.writeText(inviteUrl)
			toast.success("Invite link copied")
		} catch {
			toast.error("Failed to copy invite link")
		}
	}

	return (
		<Card className={cn("border-border/80 shadow-sm", className)}>
			<CardHeader className="pb-3">
				<CardTitle className="text-base">Invite QR — {displayName}</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col space-y-4">
				<p className="text-muted-foreground text-sm">
					Reusable invite. Clients who scan this QR (or open the link) join this law firm and are
					attributed to you. After joining, they can only notarize with this firm’s notaries.
				</p>
				{joinLinkQ.isError ? (
					<p className="text-destructive text-sm">
						{joinLinkQ.error instanceof Error
							? joinLinkQ.error.message
							: "Could not load the client invite QR."}
					</p>
				) : joinLinkQ.isPending || !inviteUrl ? (
					<p className="text-muted-foreground text-sm">Generating invite…</p>
				) : (
					<div className="flex flex-col items-center gap-4">
						<MeetingPaymentQrCanvas
							payload={inviteUrl}
							label={`Invite QR for ${displayName}`}
							width={220}
						/>
						<div className="w-full space-y-2">
							<Label htmlFor="firm-client-invite-url">Invite link</Label>
							<div className="flex gap-2">
								<Input
									id="firm-client-invite-url"
									readOnly
									value={inviteUrl}
									className="font-mono text-xs"
								/>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => void copyInviteLink()}
								>
									Copy
								</Button>
							</div>
						</div>
					</div>
				)}
			</CardContent>
		</Card>
	)
}
