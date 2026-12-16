"use client"

import * as React from "react"
import {
	ComputerIcon,
	Notification03Icon,
	NotificationOff03Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	isChatDesktopNotificationsEnabled,
	setChatDesktopNotificationsEnabled,
	subscribeChatDesktopNotificationsEnabled,
} from "@/features/messages/lib/chat-desktop-notifications"
import {
	isChatNotificationSoundMuted,
	setChatNotificationSoundMuted,
	subscribeChatNotificationSoundMuted,
} from "@/features/messages/lib/chat-notification-sound"
import { subscribeChatWebPush, unsubscribeChatWebPush } from "@/features/messages/lib/chat-web-push"
import { requestDesktopNotificationPermission } from "@/features/settings/lib/desktop-notifications"

/**
 * QChat header controls: the bell mutes or unmutes the new-message sound; the screen button turns
 * desktop pop-ups (and closed-tab push) on or off. The browser permission prompt only appears
 * from that click, never on page load.
 */
export function ChatNotificationSoundToggle() {
	const muted = React.useSyncExternalStore(
		subscribeChatNotificationSoundMuted,
		isChatNotificationSoundMuted,
		() => false
	)
	const desktopOn = React.useSyncExternalStore(
		subscribeChatDesktopNotificationsEnabled,
		isChatDesktopNotificationsEnabled,
		() => false
	)
	const [busy, setBusy] = React.useState(false)
	const soundLabel = muted ? "Turn on chat notification sound" : "Mute chat notification sound"
	const desktopLabel = desktopOn
		? "Turn off desktop notifications"
		: "Enable desktop notifications"

	const toggleDesktop = async () => {
		if (busy) return
		setBusy(true)
		try {
			if (desktopOn) {
				setChatDesktopNotificationsEnabled(false)
				await unsubscribeChatWebPush()
				toast.success("Desktop notifications are off.")
				return
			}
			const permission = await requestDesktopNotificationPermission()
			if (permission === "unsupported") {
				toast.error("This browser doesn't support desktop notifications.")
				return
			}
			if (permission !== "granted") {
				toast.error("Notifications are blocked. Allow them in your browser's site settings.")
				return
			}
			setChatDesktopNotificationsEnabled(true)
			await subscribeChatWebPush().catch(() => false)
			toast.success("Desktop notifications are on.")
		} finally {
			setBusy(false)
		}
	}

	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="lg"
				className="h-10 w-10 shrink-0 rounded-xl px-0"
				aria-label={soundLabel}
				aria-pressed={!muted}
				title={soundLabel}
				onClick={() => setChatNotificationSoundMuted(!muted)}
			>
				<HugeiconsIcon
					icon={muted ? NotificationOff03Icon : Notification03Icon}
					className="size-4"
				/>
			</Button>
			<Button
				type="button"
				variant="outline"
				size="lg"
				className={cn(
					"h-10 w-10 shrink-0 rounded-xl px-0",
					desktopOn && "border-primary text-primary"
				)}
				aria-label={desktopLabel}
				aria-pressed={desktopOn}
				title={desktopLabel}
				disabled={busy}
				onClick={() => void toggleDesktop()}
			>
				<HugeiconsIcon icon={ComputerIcon} className="size-4" />
			</Button>
		</>
	)
}
