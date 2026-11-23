"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useEnpClientJoinLinkQuery } from "@/features/enp-client-invite/api/enp-client-invite.hooks"
import { useFirmClientJoinLinkQuery } from "@/features/firm-client-invite/api/firm-client-invite.hooks"

/**
 * Copyable client invite link for Upload for client.
 * Firm workspace uses the firm join link; personal workspace uses the ENP upload QR link.
 */
export function EnpUploadClientInvitePanel({
	isFirmEnp,
	enabled,
}: {
	isFirmEnp: boolean
	enabled: boolean
}) {
	const firmJoinQ = useFirmClientJoinLinkQuery(enabled && isFirmEnp)
	const enpJoinQ = useEnpClientJoinLinkQuery(enabled && !isFirmEnp)
	const joinQ = isFirmEnp ? firmJoinQ : enpJoinQ
	const inviteUrl = joinQ.data?.inviteUrl ?? ""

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
		<div className="border-border/70 bg-muted/20 space-y-2 rounded-xl border px-3 py-3">
			<div className="space-y-1">
				<p className="text-sm font-medium">Invite a client</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					{isFirmEnp
						? "Share this link so the client can join your firm, then appear here for upload and notarization."
						: "Share this link so the client can sign up or sign in — they are added to your directory and can upload with you for notarization."}
				</p>
			</div>
			{joinQ.isError ? (
				<p className="text-destructive text-xs">
					{joinQ.error instanceof Error
						? joinQ.error.message
						: "Could not load the invite link."}
				</p>
			) : joinQ.isPending || !inviteUrl ? (
				<p className="text-muted-foreground text-xs">Generating invite link…</p>
			) : (
				<div className="space-y-1.5">
					<Label htmlFor="enp-upload-client-invite-url" className="text-xs">
						Invite link
					</Label>
					<div className="flex gap-2">
						<Input
							id="enp-upload-client-invite-url"
							readOnly
							value={inviteUrl}
							className="font-mono text-xs"
						/>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="shrink-0"
							onClick={() => void copyInviteLink()}
						>
							Copy
						</Button>
					</div>
				</div>
			)}
		</div>
	)
}
