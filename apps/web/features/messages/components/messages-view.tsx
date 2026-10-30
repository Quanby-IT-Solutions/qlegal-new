"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"
import { MessagesChatArea } from "@/features/messages/components/messages-chat-area"
import { MessagesDetailsPanel } from "@/features/messages/components/messages-details-panel"
import { MessagesNewChatDialog } from "@/features/messages/components/messages-new-chat-dialog"
import { MessagesSidebar } from "@/features/messages/components/messages-sidebar"
import { MessagesWhoPanel } from "@/features/messages/components/messages-who-panel"
import { ProfileChatConfirmDialog } from "@/features/messages/components/profile-chat-confirm-dialog"
import { MessagesProvider, useMessagesContext } from "@/features/messages/context/messages-context"

/**
 * Below xl the "Who can you message?" panel has no permanent column: phones and drawer-mode
 * tablets (e.g. ~784px with a conversation open) and the lg–xl range hidden by QUA-152 would
 * otherwise have no way to reach the directory. This button opens it in a sheet instead, so
 * the list and the conversation keep their full height (QUA-154).
 */
function MessagesDirectorySheet() {
	const [open, setOpen] = React.useState(false)
	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				render={
					<Button
						type="button"
						variant="outline"
						size="lg"
						className="h-10 shrink-0 rounded-xl xl:hidden"
						aria-label="Who can you message?"
					/>
				}
			>
				<HugeiconsIcon icon={UserMultiple02Icon} className="size-4" />
				<span className="hidden sm:inline">Directory</span>
			</SheetTrigger>
			<SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-sm">
				<SheetHeader className="border-b">
					<SheetTitle>Who can you message?</SheetTitle>
					<SheetDescription>Pick a desk to start a conversation.</SheetDescription>
				</SheetHeader>
				<MessagesWhoPanel onPeerOpened={() => setOpen(false)} />
			</SheetContent>
		</Sheet>
	)
}

function MessagesPageHeader({ showDirectory = false }: { showDirectory?: boolean }) {
	return (
		<div className="flex items-center justify-between gap-4 border-b px-4 py-4 sm:px-6">
			<div className="min-w-0">
				<h1 className="text-primary text-2xl font-semibold tracking-tight">QChat</h1>
				<p className="text-muted-foreground text-sm">
					Message your ENP, lawyers, and support team.
				</p>
			</div>
			<div className="flex shrink-0 items-center gap-2">
				{showDirectory ? <MessagesDirectorySheet /> : null}
				<MessagesNewChatDialog />
			</div>
		</div>
	)
}

function MessagesContent() {
	const { loadingConversations, selectedId } = useMessagesContext()
	const pathname = usePathname()
	const isClientQChat = pathname === "/messages"
	const [hydrated, setHydrated] = React.useState(false)

	React.useEffect(() => {
		setHydrated(true)
	}, [])

	if (!hydrated || loadingConversations) {
		return (
			<div className="bg-background flex min-h-0 flex-1 flex-col overflow-hidden">
				<MessagesPageHeader />
				<div className="flex min-h-0 flex-1">
					<div className="bg-muted/20 hidden w-72 flex-col border-r p-4 md:flex xl:w-80">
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
			<MessagesPageHeader showDirectory={isClientQChat} />
			<div className="flex min-h-0 w-full flex-1 overflow-hidden">
				<div
					className={cn(
						"bg-muted/20 flex min-h-0 w-full flex-col border-r md:w-72 xl:w-80",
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
				{/*
				 * xl, not lg: with the app shell sidebar expanded (16rem) a 1024px viewport leaves
				 * ~768px for this row, and a 320px panel plus a 320px conversation list squeezed
				 * the chat itself to ~128px. The panel waits until there is room to pay for it.
				 */}
				<div className="bg-muted/10 hidden min-h-0 w-80 shrink-0 flex-col overflow-y-auto border-l xl:flex">
					{isClientQChat ? <MessagesWhoPanel /> : <MessagesDetailsPanel />}
				</div>
			</div>
			{/*
			 * Tablet only (md to lg): at xl the panel lives in the right column, and on a phone
			 * the conversation list is the whole point of the screen — a 46vh directory beneath
			 * it ate half the viewport before the first conversation could be read. From lg
			 * (~1024px, usually with the app shell sidebar open) to xl it is hidden too, so the
			 * conversation list and the conversation pane get the full height (QUA-152).
			 */}
			{isClientQChat && !selectedId ? (
				<div className="hidden max-h-[46vh] overflow-y-auto border-t md:block lg:hidden">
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
