"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { MessagesChatArea } from "@/features/messages/components/messages-chat-area"
import { MessagesDetailsPanel } from "@/features/messages/components/messages-details-panel"
import { MessagesNewChatDialog } from "@/features/messages/components/messages-new-chat-dialog"
import { MessagesSidebar } from "@/features/messages/components/messages-sidebar"
import { MessagesWhoPanel } from "@/features/messages/components/messages-who-panel"
import { ProfileChatConfirmDialog } from "@/features/messages/components/profile-chat-confirm-dialog"
import { MessagesProvider, useMessagesContext } from "@/features/messages/context/messages-context"

function PhilippinesNotice() {
	return (
		<div className="border-b bg-sky-50 px-4 py-3 sm:px-6 dark:bg-sky-950/40">
			<div className="flex items-start gap-3">
				<HugeiconsIcon
					icon={InformationCircleIcon}
					className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-300"
				/>
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold text-sky-950 dark:text-sky-100">
						eNotarization is currently available only in the Philippines
					</p>
					<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
						At this time, electronic notarization can only be performed within the Philippines.
						Overseas Filipino Workers (OFW) and individuals located outside the country are not yet
						able to use this service. We&apos;re working to expand access in the near future — thank
						you for your patience.
					</p>
				</div>
				<Link
					href="/online-notarization-philippines"
					className="text-primary shrink-0 text-sm font-medium"
				>
					Learn More
				</Link>
			</div>
		</div>
	)
}

function MessagesPageHeader() {
	return (
		<div className="flex items-center justify-between gap-4 border-b px-4 py-4 sm:px-6">
			<div className="min-w-0">
				<h1 className="text-primary text-2xl font-semibold tracking-tight">QChat</h1>
				<p className="text-muted-foreground text-sm">
					Message your ENP, lawyers, and support team.
				</p>
			</div>
			<MessagesNewChatDialog />
		</div>
	)
}

function MessagesContent() {
	const { loadingConversations, selectedId } = useMessagesContext()
	const pathname = usePathname()
	const isClientQChat = pathname === "/messages"

	if (loadingConversations) {
		return (
			<div className="bg-background flex min-h-0 flex-1 flex-col overflow-hidden">
				{isClientQChat ? <PhilippinesNotice /> : null}
				<MessagesPageHeader />
				<div className="flex min-h-0 flex-1">
					<div className="bg-muted/20 hidden w-72 flex-col border-r p-4 md:flex lg:w-80">
						<div className="bg-muted mb-4 h-9 w-2/3 animate-pulse rounded-md" />
						<div className="bg-muted mb-4 h-9 w-full animate-pulse rounded-full" />
						<div className="bg-muted mb-2 h-16 w-full animate-pulse rounded-xl" />
						<div className="bg-muted mb-2 h-16 w-full animate-pulse rounded-xl" />
						<div className="bg-muted h-16 w-full animate-pulse rounded-xl" />
					</div>
					<div className="flex min-h-0 flex-1 flex-col overflow-hidden">
						<div className="flex items-center gap-3 border-b px-4 py-3">
							<div className="bg-muted size-9 animate-pulse rounded-full" />
							<div className="min-w-0 flex-1">
								<div className="bg-muted h-4 w-40 animate-pulse rounded-md" />
								<div className="bg-muted mt-2 h-3 w-24 animate-pulse rounded-md" />
							</div>
						</div>
						<div className="flex flex-1 items-center justify-center">
							<p className="text-muted-foreground text-sm">Loading messages…</p>
						</div>
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className="bg-background flex min-h-0 flex-1 flex-col overflow-hidden">
			{isClientQChat ? <PhilippinesNotice /> : null}
			<MessagesPageHeader />
			<div className="flex min-h-0 w-full flex-1 overflow-hidden">
				<div
					className={cn(
						"bg-muted/20 flex min-h-0 w-full flex-col border-r md:w-72 lg:w-80",
						selectedId ? "hidden md:flex" : "flex"
					)}
				>
					<MessagesSidebar />
				</div>
				<div
					className={cn(
						"flex min-h-0 min-w-0 flex-1 flex-col",
						selectedId ? "flex" : "hidden md:flex"
					)}
				>
					<MessagesChatArea />
				</div>
				<div className="bg-muted/10 hidden min-h-0 w-80 shrink-0 flex-col overflow-y-auto border-l lg:flex">
					{isClientQChat ? <MessagesWhoPanel /> : <MessagesDetailsPanel />}
				</div>
			</div>
			{isClientQChat && !selectedId ? (
				<div className="max-h-[46vh] overflow-y-auto border-t lg:hidden">
					<MessagesWhoPanel />
				</div>
			) : null}
		</div>
	)
}

export function MessagesView() {
	return (
		<MessagesProvider>
			<MessagesContent />
			<ProfileChatConfirmDialog />
		</MessagesProvider>
	)
}
