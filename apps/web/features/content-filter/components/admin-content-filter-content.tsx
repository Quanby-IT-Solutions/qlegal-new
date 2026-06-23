"use client"

import * as React from "react"
import { Add01Icon, Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { FilterTerm, ListFilterTermsInput } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Switch } from "@/core/components/ui/switch"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useCreateFilterTermMutation,
	useDeleteFilterTermMutation,
	useFilterTermsAdminQuery,
	useSetFilterTermActiveMutation,
	useUpdateFilterTermMutation,
} from "@/features/content-filter/api/filter-terms.hooks"

const LANGUAGES = ["en", "tl", "ceb", "ilo", "hil", "other"] as const
const CATEGORIES = ["profanity", "slur", "competitor"] as const
const ACTIONS = ["mask", "block"] as const

type FormState = {
	term: string
	language: (typeof LANGUAGES)[number]
	category: (typeof CATEGORIES)[number]
	action: (typeof ACTIONS)[number]
}

const EMPTY_FORM: FormState = {
	term: "",
	language: "other",
	category: "profanity",
	action: "mask",
}

export function AdminContentFilterContent() {
	const [search, setSearch] = React.useState("")
	const [category, setCategory] = React.useState("")
	const [language, setLanguage] = React.useState("")
	const [editing, setEditing] = React.useState<FilterTerm | null>(null)
	const [form, setForm] = React.useState<FormState>(EMPTY_FORM)
	const [dialogOpen, setDialogOpen] = React.useState(false)

	const queryInput = React.useMemo<ListFilterTermsInput>(
		() => ({
			page: 1,
			pageSize: 100,
			...(search.trim() ? { search: search.trim() } : {}),
			...(category ? { category: category as ListFilterTermsInput["category"] } : {}),
			...(language ? { language: language as ListFilterTermsInput["language"] } : {}),
		}),
		[category, language, search]
	)
	const termsQ = useFilterTermsAdminQuery(queryInput)
	const createTerm = useCreateFilterTermMutation()
	const updateTerm = useUpdateFilterTermMutation()
	const setActive = useSetFilterTermActiveMutation()
	const deleteTerm = useDeleteFilterTermMutation()
	const rows: FilterTerm[] = termsQ.data?.items ?? []
	const isSaving = createTerm.isPending || updateTerm.isPending

	function openCreate() {
		setEditing(null)
		setForm(EMPTY_FORM)
		setDialogOpen(true)
	}

	function openEdit(term: FilterTerm) {
		setEditing(term)
		setForm({
			term: term.term,
			language: term.language,
			category: term.category,
			action: term.action,
		})
		setDialogOpen(true)
	}

	async function submitForm(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const term = form.term.trim()
		if (!term) return

		try {
			if (editing) {
				await updateTerm.mutateAsync({ id: editing.id, ...form, term })
				toast.success("Filter term updated.")
			} else {
				await createTerm.mutateAsync({ ...form, term })
				toast.success("Filter term added.")
			}
			setDialogOpen(false)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save filter term.")
		}
	}

	async function toggleActive(term: FilterTerm, isActive: boolean) {
		try {
			await setActive.mutateAsync({ id: term.id, isActive })
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not update status.")
		}
	}

	async function removeTerm(term: FilterTerm) {
		try {
			await deleteTerm.mutateAsync(term.id)
			toast.success("Filter term deleted.")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not delete filter term.")
		}
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
				<div className="flex flex-1 flex-col gap-2 sm:flex-row">
					<Input
						value={search}
						onChange={event => setSearch(event.target.value)}
						placeholder="Search terms"
						className="sm:max-w-xs"
					/>
					<NativeSelect
						value={category}
						onChange={event => setCategory(event.target.value)}
						aria-label="Filter by category"
					>
						<NativeSelectOption value="">All categories</NativeSelectOption>
						{CATEGORIES.map(item => (
							<NativeSelectOption key={item} value={item}>
								{item}
							</NativeSelectOption>
						))}
					</NativeSelect>
					<NativeSelect
						value={language}
						onChange={event => setLanguage(event.target.value)}
						aria-label="Filter by language"
					>
						<NativeSelectOption value="">All languages</NativeSelectOption>
						{LANGUAGES.map(item => (
							<NativeSelectOption key={item} value={item}>
								{item}
							</NativeSelectOption>
						))}
					</NativeSelect>
				</div>
				<Button type="button" onClick={openCreate}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" />
					Add term
				</Button>
			</div>

			<div className="rounded-lg border">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Term</TableHead>
							<TableHead>Normalized</TableHead>
							<TableHead>Language</TableHead>
							<TableHead>Category</TableHead>
							<TableHead>Action</TableHead>
							<TableHead>Active</TableHead>
							<TableHead className="w-[96px] text-right">Actions</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{termsQ.isLoading ? (
							<TableRow>
								<TableCell colSpan={7} className="text-muted-foreground text-center">
									Loading filter terms…
								</TableCell>
							</TableRow>
						) : null}
						{termsQ.isError ? (
							<TableRow>
								<TableCell colSpan={7} className="text-destructive text-center">
									Failed to load filter terms.
								</TableCell>
							</TableRow>
						) : null}
						{!termsQ.isLoading && !termsQ.isError && rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={7} className="text-muted-foreground text-center">
									No filter terms match these filters.
								</TableCell>
							</TableRow>
						) : null}
						{rows.map(term => (
							<TableRow key={term.id}>
								<TableCell className="font-medium">{term.term}</TableCell>
								<TableCell className="text-muted-foreground font-mono text-xs">
									{term.normalized}
								</TableCell>
								<TableCell>{term.language}</TableCell>
								<TableCell>
									<Badge variant="secondary">{term.category}</Badge>
								</TableCell>
								<TableCell>
									<Badge variant={term.action === "block" ? "destructive" : "outline"}>
										{term.action}
									</Badge>
								</TableCell>
								<TableCell>
									<Switch
										checked={term.isActive}
										disabled={setActive.isPending}
										onCheckedChange={value => void toggleActive(term, value === true)}
										aria-label={`Set ${term.term} active`}
									/>
								</TableCell>
								<TableCell>
									<div className="flex justify-end gap-1">
										<Button
											type="button"
											size="icon-sm"
											variant="ghost"
											onClick={() => openEdit(term)}
											aria-label={`Edit ${term.term}`}
										>
											<HugeiconsIcon icon={PencilEdit02Icon} className="size-4" />
										</Button>
										<Button
											type="button"
											size="icon-sm"
											variant="ghost"
											onClick={() => void removeTerm(term)}
											disabled={deleteTerm.isPending}
											aria-label={`Delete ${term.term}`}
										>
											<HugeiconsIcon icon={Delete02Icon} className="size-4" />
										</Button>
									</div>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>

			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogContent>
					<form onSubmit={submitForm} className="space-y-4">
						<DialogHeader>
							<DialogTitle>{editing ? "Edit filter term" : "Add filter term"}</DialogTitle>
							<DialogDescription>Changes apply to new messages immediately.</DialogDescription>
						</DialogHeader>
						<div className="space-y-3">
							<div className="space-y-1.5">
								<Label htmlFor="filter-term">Term</Label>
								<Input
									id="filter-term"
									value={form.term}
									onChange={event => setForm(prev => ({ ...prev, term: event.target.value }))}
									required
									maxLength={120}
								/>
							</div>
							<div className="grid gap-3 sm:grid-cols-3">
								<div className="space-y-1.5">
									<Label htmlFor="filter-language">Language</Label>
									<NativeSelect
										id="filter-language"
										value={form.language}
										onChange={event =>
											setForm(prev => ({
												...prev,
												language: event.target.value as FormState["language"],
											}))
										}
										className="w-full"
									>
										{LANGUAGES.map(item => (
											<NativeSelectOption key={item} value={item}>
												{item}
											</NativeSelectOption>
										))}
									</NativeSelect>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="filter-category">Category</Label>
									<NativeSelect
										id="filter-category"
										value={form.category}
										onChange={event =>
											setForm(prev => ({
												...prev,
												category: event.target.value as FormState["category"],
											}))
										}
										className="w-full"
									>
										{CATEGORIES.map(item => (
											<NativeSelectOption key={item} value={item}>
												{item}
											</NativeSelectOption>
										))}
									</NativeSelect>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="filter-action">Action</Label>
									<NativeSelect
										id="filter-action"
										value={form.action}
										onChange={event =>
											setForm(prev => ({
												...prev,
												action: event.target.value as FormState["action"],
											}))
										}
										className="w-full"
									>
										{ACTIONS.map(item => (
											<NativeSelectOption key={item} value={item}>
												{item}
											</NativeSelectOption>
										))}
									</NativeSelect>
								</div>
							</div>
						</div>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
								Cancel
							</Button>
							<Button type="submit" disabled={isSaving || !form.term.trim()}>
								{isSaving ? "Saving…" : "Save"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	)
}
