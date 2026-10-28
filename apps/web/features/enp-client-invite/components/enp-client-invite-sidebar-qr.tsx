"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	Cancel01Icon,
	Download01Icon,
	QrCodeIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import QRCode from "qrcode"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { useSidebar } from "@/core/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { cn } from "@/core/lib/utils"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import { useEnpClientJoinLinkQuery } from "@/features/enp-client-invite/api/enp-client-invite.hooks"

const HIDDEN_STORAGE_KEY = "qlegal.enpClientInvite.sidebarHidden"
const EXPANDED_STORAGE_KEY = "qlegal.enpClientInvite.sidebarExpanded"

function readFlag(key: string, fallback = false): boolean {
	if (typeof window === "undefined") return fallback
	try {
		const value = localStorage.getItem(key)
		if (value === null) return fallback
		return value === "1"
	} catch {
		return fallback
	}
}

function writeFlag(key: string, on: boolean): void {
	if (typeof window === "undefined") return
	try {
		if (on) localStorage.setItem(key, "1")
		else localStorage.removeItem(key)
	} catch {
		// ignore quota / private mode
	}
}

function slugifyFilePart(value: string): string {
	return (
		value
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 48) || "enp"
	)
}

async function downloadInviteQrPng(inviteUrl: string, displayName: string): Promise<void> {
	const dataUrl = await QRCode.toDataURL(inviteUrl.trim(), {
		width: 512,
		margin: 2,
		errorCorrectionLevel: "H",
		type: "image/png",
	})
	const link = document.createElement("a")
	link.href = dataUrl
	link.download = `quanby-client-invite-${slugifyFilePart(displayName)}.png`
	link.rel = "noopener"
	document.body.appendChild(link)
	link.click()
	link.remove()
}

export function EnpClientInviteSidebarQr({
	enabled,
	className,
}: {
	/** True for certified independent (non-firm) ENPs. */
	enabled: boolean
	className?: string
}) {
	const { state, isMobile } = useSidebar()
	const joinLinkQ = useEnpClientJoinLinkQuery(enabled)
	const [hidden, setHidden] = React.useState(false)
	const [expanded, setExpanded] = React.useState(false)
	const [downloading, setDownloading] = React.useState(false)

	React.useEffect(() => {
		setHidden(readFlag(HIDDEN_STORAGE_KEY, false))
		setExpanded(readFlag(EXPANDED_STORAGE_KEY, false))
	}, [])

	const inviteUrl = joinLinkQ.data?.inviteUrl ?? ""
	const displayName = joinLinkQ.data?.enpDisplayName ?? "Your profile"
	const collapsedRail = state === "collapsed" && !isMobile

	async function copyInviteLink() {
		if (!inviteUrl) return
		try {
			await navigator.clipboard.writeText(inviteUrl)
			toast.success("Invite link copied")
		} catch {
			toast.error("Failed to copy invite link")
		}
	}

	async function downloadInviteQr() {
		if (!inviteUrl || downloading) return
		setDownloading(true)
		try {
			await downloadInviteQrPng(inviteUrl, displayName)
			toast.success("QR code saved")
		} catch {
			toast.error("Failed to save QR code")
		} finally {
			setDownloading(false)
		}
	}

	function setHiddenPreference(next: boolean) {
		setHidden(next)
		writeFlag(HIDDEN_STORAGE_KEY, next)
		if (next) {
			setExpanded(false)
			writeFlag(EXPANDED_STORAGE_KEY, false)
		}
	}

	function setExpandedPreference(next: boolean) {
		setExpanded(next)
		writeFlag(EXPANDED_STORAGE_KEY, next)
	}

	if (!enabled) return null
	if (joinLinkQ.isError) return null
	if (!joinLinkQ.isPending && !inviteUrl) return null

	if (collapsedRail) {
		return (
			<div className={cn("flex justify-center py-1", className)}>
				<Tooltip>
					<TooltipTrigger
						render={
							<button
								type="button"
								onClick={() => {
									if (hidden) setHiddenPreference(false)
									setExpandedPreference(true)
								}}
								className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex size-8 items-center justify-center rounded-md"
								aria-label="Show client invite QR code"
							>
								<HugeiconsIcon icon={QrCodeIcon} strokeWidth={1.75} className="size-4" />
							</button>
						}
					/>
					<TooltipContent side="right">
						{hidden ? "Show client invite" : "Client invite QR"}
					</TooltipContent>
				</Tooltip>
			</div>
		)
	}

	if (hidden) {
		return (
			<div className={cn("px-1 pb-1", className)}>
				<button
					type="button"
					onClick={() => {
						setHiddenPreference(false)
						setExpandedPreference(true)
					}}
					className="text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors"
				>
					<HugeiconsIcon icon={QrCodeIcon} strokeWidth={1.75} className="size-3.5 shrink-0" />
					<span className="truncate">Show client invite</span>
				</button>
			</div>
		)
	}

	return (
		<div className={cn("px-1 pb-1", className)}>
			<div className="border-sidebar-border/70 overflow-hidden rounded-lg border">
				<div className="flex items-center gap-0.5 px-1.5 py-1">
					<button
						type="button"
						onClick={() => setExpandedPreference(!expanded)}
						aria-expanded={expanded}
						className="hover:bg-sidebar-accent text-sidebar-foreground flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs transition-colors"
					>
						<span className="bg-primary/10 text-primary flex size-6 shrink-0 items-center justify-center rounded-md">
							<HugeiconsIcon icon={QrCodeIcon} strokeWidth={1.75} className="size-3.5" />
						</span>
						<span className="min-w-0 flex-1">
							<span className="block truncate font-medium">Client invite</span>
							<span className="text-muted-foreground block truncate text-[0.625rem] leading-tight">
								{expanded ? "Tap to collapse" : "Tap to show QR"}
							</span>
						</span>
						<HugeiconsIcon
							icon={expanded ? ArrowUp01Icon : ArrowDown01Icon}
							strokeWidth={2}
							className="text-muted-foreground size-3.5 shrink-0"
						/>
					</button>
					<Tooltip>
						<TooltipTrigger
							render={
								<button
									type="button"
									onClick={() => setHiddenPreference(true)}
									className="text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex size-7 shrink-0 items-center justify-center rounded-md"
									aria-label="Hide client invite"
								>
									<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-3.5" />
								</button>
							}
						/>
						<TooltipContent side="top">Hide</TooltipContent>
					</Tooltip>
				</div>

				{expanded ? (
					<div className="border-sidebar-border/60 flex flex-col items-center gap-2.5 border-t px-3 pt-2.5 pb-3">
						{joinLinkQ.isPending || !inviteUrl ? (
							<div className="bg-muted/80 size-[120px] animate-pulse rounded-md" aria-hidden />
						) : (
							<MeetingPaymentQrCanvas
								payload={inviteUrl}
								label={`Client upload QR for ${displayName}`}
								width={120}
								className="shadow-sm"
							/>
						)}
						<div className="flex w-full gap-1.5">
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-8 flex-1 text-xs"
								disabled={!inviteUrl}
								onClick={() => void copyInviteLink()}
							>
								Copy link
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-8 flex-1 gap-1 text-xs"
								disabled={!inviteUrl || downloading}
								onClick={() => void downloadInviteQr()}
							>
								<HugeiconsIcon icon={Download01Icon} strokeWidth={2} className="size-3.5" />
								{downloading ? "Saving…" : "Save"}
							</Button>
						</div>
					</div>
				) : null}
			</div>
		</div>
	)
}
