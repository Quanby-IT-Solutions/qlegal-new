"use client"

import * as React from "react"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ChatbotKnowledgeItem } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminChatbotKnowledgeQuery,
	useDeleteChatbotKnowledgeItemMutation,
	useSetChatbotKnowledgeItemFeaturedMutation,
} from "@/features/admin/api/admin.hooks"

import { AdminChatbotKnowledgeFormDialog } from "./admin-chatbot-knowledge-form-dialog"

const PAGE_SIZE = 20
const KIND_FILTERS = ["all", "chunk", "quick_answer"] as const

function KnowledgeItemRow({
	item,
	onEdit,
}: {
	item: ChatbotKnowledgeItem
	onEdit: (item: ChatbotKnowledgeItem) => void
}) {
	const [deleteOpen, setDeleteOpen] = React.useState(false)
	const [deleteError, setDeleteError] = React.useState<string>()
	const [featuredError, setFeaturedError] = React.useState<string>()
	const deleteMutation = useDeleteChatbotKnowledgeItemMutation()
	const featuredMutation = useSetChatbotKnowledgeItemFeaturedMutation()

	async function handleDelete() {
		setDeleteError(undefined)
		try {
			await deleteMutation.mutateAsync({ id: item.id })
			setDeleteOpen(false)
		} catch (caught) {
			setDeleteError(caught instanceof Error ? caught.message : "Could not delete this item.")
		}
	}

	async function handleToggleFeatured() {
		setFeaturedError(undefined)
		try {
			await featuredMutation.mutateAsync({ id: item.id, isFeatured: !item.isFeatured })
		} catch (caught) {
			setFeaturedError(caught instanceof Error ? caught.message : "Could not update this item.")
		}
	}

	return (
		<TableRow>
			<TableCell>
				<Badge variant="outline">{item.section}</Badge>
			</TableCell>
			<TableCell>
				<Badge variant="secondary">{item.kind}</Badge>
			</TableCell>
			<TableCell className="max-w-[24rem]">
				<p className="truncate text-sm">{item.heading}</p>
			</TableCell>
			<TableCell>
				<Badge variant={item.source === "ocr" ? "default" : "outline"}>{item.source}</Badge>
			</TableCell>
			<TableCell>
				<button
					type="button"
					onClick={() => void handleToggleFeatured()}
					disabled={featuredMutation.isPending || item.kind !== "quick_answer"}
					title={
						item.kind !== "quick_answer"
							? "Only quick_answer items can be featured"
							: item.isFeatured
								? "Remove from chatbot greeting chips"
								: "Show as a chatbot greeting chip"
					}
					className="hover:bg-muted rounded-full p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
				>
					<HugeiconsIcon
						icon={StarIcon}
						className={
							item.isFeatured
								? "size-4.5 fill-amber-400 text-amber-500"
								: "size-4.5 text-muted-foreground"
						}
						strokeWidth={2}
					/>
				</button>
				{featuredError ? <p className="text-destructive mt-1 text-xs">{featuredError}</p> : null}
			</TableCell>
			<TableCell className="space-x-2 text-right">
				<Button type="button" variant="outline" size="sm" onClick={() => onEdit(item)}>
					Edit
				</Button>
				<AlertDialog
					open={deleteOpen}
					onOpenChange={openValue => {
						setDeleteOpen(openValue)
						if (openValue) setDeleteError(undefined)
					}}
				>
					<AlertDialogTrigger
						render={
							<Button
								type="button"
								variant="destructive"
								size="sm"
								disabled={deleteMutation.isPending}
							>
								Delete
							</Button>
						}
					/>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Delete this knowledge item?</AlertDialogTitle>
							<AlertDialogDescription>
								<strong>{item.heading}</strong> will be permanently removed from the chatbot&apos;s
								knowledge base. This can&apos;t be undone.
							</AlertDialogDescription>
						</AlertDialogHeader>
						{deleteError ? <p className="text-destructive text-sm">{deleteError}</p> : null}
						<AlertDialogFooter>
							<AlertDialogCancel>Cancel</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={deleteMutation.isPending}
								onClick={() => void handleDelete()}
							>
								{deleteMutation.isPending ? "Deleting…" : "Delete"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</TableCell>
		</TableRow>
	)
}

export function AdminChatbotFaqsContent() {
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [kind, setKind] = React.useState<(typeof KIND_FILTERS)[number]>("all")
	const [dialogOpen, setDialogOpen] = React.useState(false)
	const [editingItem, setEditingItem] = React.useState<ChatbotKnowledgeItem>()

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const listQuery = useAdminChatbotKnowledgeQuery({
		limit: PAGE_SIZE,
		offset,
		...(query ? { q: query } : {}),
		...(kind !== "all" ? { kind } : {}),
	})

	const items = listQuery.data?.items ?? []
	const total = listQuery.data?.total ?? 0

	function openCreate() {
		setEditingItem(undefined)
		setDialogOpen(true)
	}

	function openEdit(item: ChatbotKnowledgeItem) {
		setEditingItem(item)
		setDialogOpen(true)
	}

	return (
		<Card>
			<CardHeader className="gap-4">
				<div className="flex items-start justify-between gap-4">
					<div>
						<CardTitle>Chatbot knowledge base</CardTitle>
						<p className="text-muted-foreground mt-1 text-sm">
							FAQ answers and retrieval content the chatbot draws from.
						</p>
					</div>
					<Button type="button" onClick={openCreate}>
						Add item
					</Button>
				</div>
				<div className="grid grid-cols-1 gap-3 sm:max-w-2xl sm:grid-cols-2">
					<Input
						placeholder="Search heading or answer"
						value={searchInput}
						onChange={e => setSearchInput(e.target.value)}
					/>
					<Select
						value={kind}
						onValueChange={value => {
							setKind(value as (typeof KIND_FILTERS)[number])
							setPage(0)
						}}
					>
						<SelectTrigger>
							<SelectValue>{kind === "all" ? "All kinds" : kind}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{KIND_FILTERS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All kinds" : option}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent>
				{listQuery.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No knowledge base items found.</p>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Section</TableHead>
									<TableHead>Kind</TableHead>
									<TableHead>Heading</TableHead>
									<TableHead>Source</TableHead>
									<TableHead>Featured</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(item => (
									<KnowledgeItemRow key={item.id} item={item} onEdit={openEdit} />
								))}
							</TableBody>
						</Table>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {offset + 1}-{Math.min(offset + items.length, total)} of {total}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={page === 0}
									onClick={() => setPage(p => Math.max(0, p - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={offset + PAGE_SIZE >= total}
									onClick={() => setPage(p => p + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					</>
				)}
			</CardContent>
			<AdminChatbotKnowledgeFormDialog
				open={dialogOpen}
				onOpenChange={setDialogOpen}
				item={editingItem}
			/>
		</Card>
	)
}
