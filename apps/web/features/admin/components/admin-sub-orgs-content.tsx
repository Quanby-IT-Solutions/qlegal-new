"use client"

import * as React from "react"
import { toast } from "sonner"

import type { AdminDoconchainSubOrg } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminDoconchainParentOrgQuery,
	useAdminDoconchainSubOrgsQuery,
	useAdminDoconchainSubOrgTypesQuery,
	useCreateAdminDoconchainSubOrgMutation,
} from "@/features/admin/api/admin.hooks"

function formatIsoDate(value: string | null | undefined): string {
	if (!value) return "—"
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toISOString().slice(0, 10)
}

function ParentOrgCreditsCard() {
	const { data, isPending, isError, error, refetch } = useAdminDoconchainParentOrgQuery()
	const org = data?.organization ?? null
	const credits = data?.credits ?? null
	const usedPct =
		credits && credits.total > 0
			? Math.min(100, Math.round((credits.used / credits.total) * 100))
			: 0

	return (
		<Card>
			<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
				<div className="space-y-1">
					<CardTitle>Parent organization</CardTitle>
					<p className="text-muted-foreground text-sm">
						DocOnChain main organization and credit balance
					</p>
				</div>
				<Button variant="outline" size="sm" onClick={() => refetch()} disabled={isPending}>
					Refresh
				</Button>
			</CardHeader>
			<CardContent className="space-y-4">
				{isPending && <p className="text-muted-foreground text-sm">Loading parent organization…</p>}

				{(isError || (data?.error && !credits)) && (
					<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
						<span>
							{isError
								? error instanceof Error
									? error.message
									: "Failed to load DocOnChain parent organization"
								: data?.error}
						</span>
						<Button variant="outline" size="sm" onClick={() => refetch()}>
							Retry
						</Button>
					</div>
				)}

				{!isError && data?.error && credits ? (
					<p className="text-muted-foreground text-sm">{data.error}</p>
				) : null}

				{!isPending && org && (
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">Name</p>
							<p className="mt-1 font-medium">{org.name}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">ID</p>
							<p className="mt-1 font-mono text-sm">{org.id}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">Type</p>
							<p className="mt-1 text-sm">{org.type ?? "—"}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">Updated</p>
							<p className="mt-1 text-sm">{formatIsoDate(org.updatedAt ?? org.createdAt)}</p>
						</div>
					</div>
				)}

				{!isPending && !org && !isError && !data?.error && (
					<p className="text-muted-foreground text-sm">No DocOnChain parent organization found.</p>
				)}

				{credits && (
					<div className="space-y-2">
						<div className="flex flex-wrap items-end justify-between gap-2">
							<div>
								<p className="text-muted-foreground text-xs tracking-wide uppercase">Credits</p>
								<p className="mt-1 text-sm">
									<span className="font-semibold tabular-nums">{credits.remaining}</span>
									<span className="text-muted-foreground"> remaining of </span>
									<span className="font-semibold tabular-nums">{credits.total}</span>
								</p>
							</div>
							<p className="text-muted-foreground text-sm tabular-nums">
								{credits.used} used ({usedPct}%)
							</p>
						</div>
						<div className="bg-muted h-2 overflow-hidden rounded-full">
							<div
								className="bg-primary h-full rounded-full transition-[width]"
								style={{ width: `${usedPct}%` }}
							/>
						</div>
					</div>
				)}
			</CardContent>
		</Card>
	)
}

function statusVariant(status: string | null): "default" | "secondary" | "destructive" {
	const lower = (status ?? "").toLowerCase()
	if (lower === "active") return "default"
	if (lower.includes("inactive") || lower.includes("deleted")) return "destructive"
	return "secondary"
}

export function AdminSubOrgsContent() {
	const { data: orgs = [], isPending, isError, error, refetch } = useAdminDoconchainSubOrgsQuery()
	const typesQ = useAdminDoconchainSubOrgTypesQuery()
	const createSubOrg = useCreateAdminDoconchainSubOrgMutation()

	const [createOpen, setCreateOpen] = React.useState(false)
	const [createName, setCreateName] = React.useState("")
	const [createAddress, setCreateAddress] = React.useState("")
	const [createType, setCreateType] = React.useState("Department")
	const [createPhoto, setCreatePhoto] = React.useState<{
		filename: string
		contentType: string
		base64: string
	} | null>(null)
	const [createPhotoLabel, setCreatePhotoLabel] = React.useState("")

	const typeOptions = typesQ.data ?? []

	React.useEffect(() => {
		if (!createOpen) return
		if (typeOptions.length === 0) return
		const stillValid = typeOptions.some(t => t.name === createType)
		if (!stillValid) setCreateType(typeOptions[0]?.name ?? "Department")
	}, [createOpen, createType, typeOptions])

	function resetCreateForm() {
		setCreateName("")
		setCreateAddress("")
		setCreateType(typeOptions[0]?.name ?? "Department")
		setCreatePhoto(null)
		setCreatePhotoLabel("")
	}

	async function readPhotoFile(file: File) {
		const allowed = ["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"]
		if (!allowed.includes(file.type)) {
			toast.error("Photo must be PNG, JPEG, GIF, or WebP")
			return
		}
		if (file.size > 5 * 1024 * 1024) {
			toast.error("Photo must be 5MB or smaller")
			return
		}
		const buffer = await file.arrayBuffer()
		const bytes = new Uint8Array(buffer)
		let binary = ""
		for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
		const base64 = btoa(binary)
		setCreatePhoto({
			filename: file.name,
			contentType: file.type || "image/png",
			base64,
		})
		setCreatePhotoLabel(file.name)
	}

	async function handleCreate() {
		const name = createName.trim()
		const address = createAddress.trim()
		if (!name || !address || !createType) {
			toast.error("Name, address, and type are required")
			return
		}
		try {
			await createSubOrg.mutateAsync({
				name,
				address,
				subOrganizationTypeName: createType,
				photo: createPhoto ?? undefined,
			})
			toast.success("DocOnChain sub-organization created")
			setCreateOpen(false)
			resetCreateForm()
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to create DocOnChain sub-organization"))
		}
	}

	return (
		<>
			<ParentOrgCreditsCard />

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>DocOnChain sub-organizations</CardTitle>
						<p className="text-muted-foreground text-sm">
							Created under the parent organization via DocOnChain
						</p>
					</div>
					<Button size="sm" onClick={() => setCreateOpen(true)}>
						Create sub-org
					</Button>
				</CardHeader>
				<CardContent className="space-y-4">
					{isError && (
						<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
							<span>
								{error instanceof Error
									? error.message
									: "Failed to load DocOnChain sub-organizations"}
							</span>
							<Button variant="outline" size="sm" onClick={() => refetch()}>
								Retry
							</Button>
						</div>
					)}

					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>Address</TableHead>
								<TableHead>Credits</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Created</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{isPending && (
								<TableRow>
									<TableCell colSpan={6} className="text-muted-foreground text-center">
										Loading DocOnChain sub-organizations…
									</TableCell>
								</TableRow>
							)}
							{!isPending &&
								orgs.map((org: AdminDoconchainSubOrg) => (
									<TableRow key={org.uuid || org.id}>
										<TableCell>
											<div className="font-medium">{org.name}</div>
											<div className="text-muted-foreground font-mono text-xs">{org.uuid}</div>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{org.type ?? "—"}
										</TableCell>
										<TableCell className="text-sm">{org.address ?? "—"}</TableCell>
										<TableCell className="text-sm tabular-nums">
											{org.remainingCredits !== null && org.totalCredits !== null
												? `${org.remainingCredits} / ${org.totalCredits}`
												: "—"}
										</TableCell>
										<TableCell>
											<Badge variant={statusVariant(org.status)}>
												{(org.status ?? "unknown").toLowerCase()}
											</Badge>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{formatIsoDate(org.createdAt)}
										</TableCell>
									</TableRow>
								))}
							{!isPending && !isError && orgs.length === 0 && (
								<TableRow>
									<TableCell colSpan={6} className="text-muted-foreground text-center">
										No DocOnChain sub-organizations yet. Create one to get started.
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			<Dialog
				open={createOpen}
				onOpenChange={open => {
					setCreateOpen(open)
					if (!open) resetCreateForm()
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Create DocOnChain sub-organization</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 py-2">
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-name">Name</Label>
							<Input
								id="dc-sub-org-name"
								value={createName}
								onChange={e => setCreateName(e.target.value)}
								placeholder="e.g. Quezon City Branch"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-address">Address</Label>
							<Input
								id="dc-sub-org-address"
								value={createAddress}
								onChange={e => setCreateAddress(e.target.value)}
								placeholder="Address or contact details"
							/>
						</div>
						<div className="space-y-2">
							<Label>Type</Label>
							<Select
								value={createType}
								onValueChange={value => {
									if (typeof value === "string" && value) setCreateType(value)
								}}
							>
								<SelectTrigger>
									<SelectValue>{createType || "Select type"}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{(typeOptions.length > 0
										? typeOptions
										: [
												{ id: "Department", name: "Department", description: null },
												{ id: "Client", name: "Client", description: null },
												{ id: "Partner", name: "Partner", description: null },
												{ id: "Company", name: "Company", description: null },
											]
									).map(t => (
										<SelectItem key={t.id} value={t.name}>
											{t.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-photo">Photo (optional)</Label>
							<Input
								id="dc-sub-org-photo"
								type="file"
								accept="image/png,image/jpeg,image/gif,image/webp"
								onChange={e => {
									const file = e.target.files?.[0]
									if (file) void readPhotoFile(file)
									else {
										setCreatePhoto(null)
										setCreatePhotoLabel("")
									}
								}}
							/>
							{createPhotoLabel ? (
								<p className="text-muted-foreground text-xs">{createPhotoLabel}</p>
							) : (
								<p className="text-muted-foreground text-xs">
									Branding image used on emails and the signing page
								</p>
							)}
						</div>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setCreateOpen(false)}>
							Cancel
						</Button>
						<Button
							onClick={() => void handleCreate()}
							disabled={
								createSubOrg.isPending || !createName.trim() || !createAddress.trim() || !createType
							}
						>
							{createSubOrg.isPending ? "Creating…" : "Create"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}
