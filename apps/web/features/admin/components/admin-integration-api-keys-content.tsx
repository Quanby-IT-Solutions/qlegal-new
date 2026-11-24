"use client"

import * as React from "react"
import {
	Add01Icon,
	Copy01Icon,
	Loading03Icon,
	Search01Icon,
	ViewIcon,
	ViewOffIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type {
	AdminCreateIntegrationApiKeyResult,
	AdminIntegrationApiKey,
	IntegrationEnpProfile,
	ListIntegrationEnpsResult,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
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
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminIntegrationApiKeysQuery,
	useCreateIntegrationApiKeyMutation,
	useRevealIntegrationApiKeyMutation,
	useRevokeIntegrationApiKeyMutation,
	useRotateIntegrationWebhookSecretMutation,
	useUpdateIntegrationApiKeyMutation,
} from "@/features/admin/api/admin.hooks"
import { env } from "@/env"

function externalEnpsUrl(path = ""): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/external/enps${path}`
}

function formatDateTime(value: string | null): string {
	if (!value) return "—"
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 19)
	return d.toLocaleString()
}

function KeyStatusBadge({ apiKey }: { apiKey: AdminIntegrationApiKey }) {
	if (apiKey.revokedAt) {
		return <Badge variant="destructive">Revoked</Badge>
	}
	// eslint-disable-next-line react-hooks/purity
	if (apiKey.expiresAt && new Date(apiKey.expiresAt).getTime() <= Date.now()) {
		return <Badge variant="secondary">Expired</Badge>
	}
	return <Badge variant="default">Active</Badge>
}

type IntegrationScope = AdminIntegrationApiKey["scopes"][number]

const SCOPE_OPTIONS: { value: IntegrationScope; label: string; description: string }[] = [
	{ value: "enps:read", label: "enps:read", description: "Read the public ENP directory" },
	{
		value: "notarization",
		label: "notarization",
		description: `Link ${brand.shortName} users (/connect) and notarize on their behalf`,
	},
	{
		value: "billing:read",
		label: "billing:read",
		description: "Read ENP Qredit usage (IEN, REN, consultation) for billing",
	},
]

type PartnerSettingsDraft = {
	scopes: IntegrationScope[]
	redirectUrisText: string
	webhookUrl: string
	documentReturnUrl: string
	documentReturnApiKey: string
}

const EMPTY_PARTNER_SETTINGS: PartnerSettingsDraft = {
	scopes: ["enps:read"],
	redirectUrisText: "",
	webhookUrl: "",
	documentReturnUrl: "",
	documentReturnApiKey: "",
}

function parseRedirectUris(text: string): string[] {
	return [
		...new Set(
			text
				.split(/\r?\n/)
				.map(line => line.trim())
				.filter(Boolean)
		),
	]
}

function PartnerSettingsFields({
	idPrefix,
	value,
	onChange,
	documentReturn,
}: {
	idPrefix: string
	value: PartnerSettingsDraft
	onChange: (next: PartnerSettingsDraft) => void
	/** Only on existing keys; the create input has no document-return fields. */
	documentReturn?: { hasApiKey: boolean }
}) {
	const notarization = value.scopes.includes("notarization")
	return (
		<div className="space-y-4">
			<div className="space-y-2">
				<Label>Scopes</Label>
				{SCOPE_OPTIONS.map(option => {
					const checked = value.scopes.includes(option.value)
					return (
						<label
							key={option.value}
							htmlFor={`${idPrefix}-scope-${option.value}`}
							className="flex items-start gap-2 text-sm"
						>
							<Checkbox
								id={`${idPrefix}-scope-${option.value}`}
								checked={checked}
								onCheckedChange={next => {
									const scopes = next
										? [...value.scopes, option.value]
										: value.scopes.filter(scope => scope !== option.value)
									onChange({ ...value, scopes: [...new Set(scopes)] })
								}}
							/>
							<span>
								<code>{option.label}</code>
								<span className="text-muted-foreground block text-xs">{option.description}</span>
							</span>
						</label>
					)
				})}
			</div>
			{notarization ? (
				<>
					<div className="space-y-2">
						<Label htmlFor={`${idPrefix}-redirect-uris`}>Redirect URIs (one per line)</Label>
						<Textarea
							id={`${idPrefix}-redirect-uris`}
							value={value.redirectUrisText}
							onChange={e => onChange({ ...value, redirectUrisText: e.target.value })}
							placeholder="https://dms.example.com/integrations/qlegal/callback"
							rows={3}
							className="font-mono text-xs"
						/>
						<p className="text-muted-foreground text-xs">
							Exact-match allowlist for <code>/connect?redirect_uri=…</code>. HTTPS only (http
							allowed for localhost).
						</p>
					</div>
					<div className="space-y-2">
						<Label htmlFor={`${idPrefix}-webhook-url`}>Webhook URL (optional)</Label>
						<Input
							id={`${idPrefix}-webhook-url`}
							value={value.webhookUrl}
							onChange={e => onChange({ ...value, webhookUrl: e.target.value })}
							placeholder="https://dms.example.com/integrations/qlegal/webhooks"
							className="font-mono text-xs"
						/>
					</div>
					{documentReturn ? (
						<>
							<div className="space-y-2">
								<Label htmlFor={`${idPrefix}-return-url`}>
									Notarized document return URL (optional)
								</Label>
								<Input
									id={`${idPrefix}-return-url`}
									value={value.documentReturnUrl}
									onChange={e => onChange({ ...value, documentReturnUrl: e.target.value })}
									placeholder="https://dms.example.com/api/v1/documents/{dmsDocumentId}/versions"
									className="font-mono text-xs"
								/>
								<p className="text-muted-foreground text-xs">
									{brand.shortName} POSTs the notarized PDF here (multipart, field <code>file</code>
									) for documents sent via <code>POST /partner/documents</code>.{" "}
									<code>{"{dmsDocumentId}"}</code> is replaced with the partner&apos;s document ID.
								</p>
							</div>
							<div className="space-y-2">
								<Label htmlFor={`${idPrefix}-return-key`}>
									Partner API key for the return call
								</Label>
								<Input
									id={`${idPrefix}-return-key`}
									type="password"
									autoComplete="off"
									value={value.documentReturnApiKey}
									onChange={e => onChange({ ...value, documentReturnApiKey: e.target.value })}
									placeholder={
										documentReturn.hasApiKey ? "Configured — leave blank to keep" : "Not set"
									}
									className="font-mono text-xs"
								/>
								<p className="text-muted-foreground text-xs">
									Sent as <code>Authorization: Bearer …</code> and <code>X-Api-Key</code>. Stored
									encrypted and never shown again.
								</p>
							</div>
						</>
					) : null}
				</>
			) : null}
		</div>
	)
}

function SecretDialog({
	secret,
	onClose,
}: {
	secret: { title: string; value: string } | null
	onClose: () => void
}) {
	return (
		<Dialog
			open={Boolean(secret)}
			onOpenChange={open => {
				if (!open) onClose()
			}}
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{secret?.title}</DialogTitle>
					<DialogDescription>
						Shown once. The partner uses it to verify the <code>X-Qlegal-Signature</code> header on
						webhook deliveries.
					</DialogDescription>
				</DialogHeader>
				<code className="bg-muted block overflow-auto rounded-md p-3 text-xs break-all">
					{secret?.value}
				</code>
				<DialogFooter className="gap-2 sm:gap-0">
					<Button type="button" variant="outline" onClick={onClose}>
						Close
					</Button>
					<Button
						type="button"
						onClick={async () => {
							if (!secret) return
							try {
								await navigator.clipboard.writeText(secret.value)
								toast.success("Secret copied")
							} catch {
								toast.error("Could not copy secret")
							}
						}}
					>
						<HugeiconsIcon icon={Copy01Icon} className="size-4" />
						Copy
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function CreatedKeyPanel({
	result,
	onDismiss,
}: {
	result: AdminCreateIntegrationApiKeyResult
	onDismiss: () => void
}) {
	async function copyKey() {
		try {
			await navigator.clipboard.writeText(result.apiKey)
			toast.success("API key copied")
		} catch {
			toast.error("Could not copy API key")
		}
	}

	return (
		<Card className="border-primary/40 bg-primary/5">
			<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
				<div className="space-y-1">
					<CardTitle className="text-base">API key created</CardTitle>
					<p className="text-muted-foreground text-sm">
						Shown once for {result.name}. It was filled into the Fetch ENPs tester below for
						external API calls.
					</p>
				</div>
				<Button variant="ghost" size="sm" onClick={onDismiss}>
					Dismiss
				</Button>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
				<code className="bg-background border-border overflow-x-auto rounded-md border px-3 py-2 text-sm break-all">
					{result.apiKey}
				</code>
				<Button type="button" variant="outline" size="sm" onClick={copyKey}>
					<HugeiconsIcon icon={Copy01Icon} className="size-4" />
					Copy
				</Button>
			</CardContent>
		</Card>
	)
}

function FetchEnpsTester({
	apiKey,
	onApiKeyChange,
}: {
	apiKey: string
	onApiKeyChange: (value: string) => void
}) {
	const [keyVisible, setKeyVisible] = React.useState(false)
	const [search, setSearch] = React.useState("")
	const [enpId, setEnpId] = React.useState("")
	const [loading, setLoading] = React.useState(false)
	const [listResult, setListResult] = React.useState<ListIntegrationEnpsResult | null>(null)
	const [singleResult, setSingleResult] = React.useState<IntegrationEnpProfile | null>(null)
	const [fetchError, setFetchError] = React.useState<string | null>(null)

	async function callExternal(path: string): Promise<unknown> {
		const key = apiKey.trim()
		if (!key) {
			throw new Error("Create or paste an API key first")
		}
		const res = await fetch(externalEnpsUrl(path), {
			method: "GET",
			headers: {
				Authorization: `Bearer ${key}`,
				Accept: "application/json",
			},
		})
		const text = await res.text()
		let body: unknown = null
		try {
			body = text ? JSON.parse(text) : null
		} catch {
			body = text
		}
		if (!res.ok) {
			const message =
				typeof body === "object" &&
				body !== null &&
				"message" in body &&
				typeof (body as { message: unknown }).message === "string"
					? (body as { message: string }).message
					: `HTTP ${res.status}`
			throw new Error(message)
		}
		return body
	}

	async function handleList() {
		setLoading(true)
		setFetchError(null)
		setSingleResult(null)
		try {
			const params = new URLSearchParams({ limit: "20", page: "0" })
			if (search.trim()) params.set("search", search.trim())
			const data = (await callExternal(`?${params.toString()}`)) as ListIntegrationEnpsResult
			setListResult(data)
			toast.success(`Fetched ${data.items.length} of ${data.total} ENPs`)
		} catch (err) {
			setListResult(null)
			const message = err instanceof Error ? err.message : "Fetch failed"
			setFetchError(message)
			toast.error(message)
		} finally {
			setLoading(false)
		}
	}

	async function handleGetOne() {
		const id = enpId.trim()
		if (!id) {
			toast.error("Enter an ENP user id")
			return
		}
		setLoading(true)
		setFetchError(null)
		try {
			const data = (await callExternal(`/${encodeURIComponent(id)}`)) as IntegrationEnpProfile
			setSingleResult(data)
			toast.success(`Loaded ${data.firstName} ${data.lastName}`)
		} catch (err) {
			setSingleResult(null)
			const message = err instanceof Error ? err.message : "Fetch failed"
			setFetchError(message)
			toast.error(message)
		} finally {
			setLoading(false)
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Fetch ENPs</CardTitle>
				<p className="text-muted-foreground text-sm">
					Calls <code className="text-foreground">GET /api/v1/external/enps</code> with an
					integration API key — the same path external systems use.
				</p>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="fetch-enps-api-key">API key</Label>
					<div className="flex gap-2">
						<Input
							id="fetch-enps-api-key"
							type={keyVisible ? "text" : "password"}
							autoComplete="off"
							value={apiKey}
							onChange={e => onApiKeyChange(e.target.value)}
							placeholder="Create a key below — it appears here automatically"
							className="font-mono text-sm"
						/>
						<Button
							type="button"
							variant="outline"
							size="icon"
							className="shrink-0"
							aria-label={keyVisible ? "Hide API key" : "Reveal API key"}
							onClick={() => setKeyVisible(v => !v)}
						>
							<HugeiconsIcon icon={keyVisible ? ViewOffIcon : ViewIcon} className="size-4" />
						</Button>
					</div>
				</div>

				<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
					<div className="min-w-0 flex-1 space-y-2">
						<Label htmlFor="fetch-enps-search">Search (optional)</Label>
						<Input
							id="fetch-enps-search"
							value={search}
							onChange={e => setSearch(e.target.value)}
							placeholder="Name, email, roll no, NPN…"
						/>
					</div>
					<Button type="button" onClick={handleList} disabled={loading}>
						{loading ? (
							<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
						) : (
							<HugeiconsIcon icon={Search01Icon} className="size-4" />
						)}
						List ENPs
					</Button>
				</div>

				<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
					<div className="min-w-0 flex-1 space-y-2">
						<Label htmlFor="fetch-enps-id">ENP user id (optional)</Label>
						<Input
							id="fetch-enps-id"
							value={enpId}
							onChange={e => setEnpId(e.target.value)}
							placeholder="Paste a user id from the list"
						/>
					</div>
					<Button type="button" variant="outline" onClick={handleGetOne} disabled={loading}>
						Get one
					</Button>
				</div>

				{fetchError ? <p className="text-destructive text-sm">{fetchError}</p> : null}

				{loading && !listResult && !singleResult ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : null}

				{listResult ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">
							Showing {listResult.items.length} of {listResult.total}
						</p>
						{listResult.items.length === 0 ? (
							<p className="text-muted-foreground text-sm">No ENPs matched.</p>
						) : (
							<div className="overflow-x-auto rounded-md border">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead>Name</TableHead>
											<TableHead>Email</TableHead>
											<TableHead>Certificate</TableHead>
											<TableHead>City</TableHead>
											<TableHead>User id</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{listResult.items.map(enp => (
											<TableRow key={enp.id}>
												<TableCell className="font-medium">
													{enp.firstName} {enp.lastName}
												</TableCell>
												<TableCell>{enp.email}</TableCell>
												<TableCell>
													<Badge variant="secondary">{enp.certificateStatus}</Badge>
												</TableCell>
												<TableCell className="text-muted-foreground text-sm">
													{enp.cityProvince ?? "—"}
												</TableCell>
												<TableCell>
													<button
														type="button"
														className="text-primary font-mono text-xs underline-offset-2 hover:underline"
														onClick={() => setEnpId(enp.id)}
													>
														{enp.id}
													</button>
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						)}
					</div>
				) : null}

				{singleResult ? (
					<pre className="bg-muted max-h-80 overflow-auto rounded-md p-3 text-xs">
						{JSON.stringify(singleResult, null, 2)}
					</pre>
				) : null}
			</CardContent>
		</Card>
	)
}

export function AdminIntegrationApiKeysContent() {
	const { data, isLoading, isError, error } = useAdminIntegrationApiKeysQuery()
	const createMutation = useCreateIntegrationApiKeyMutation()
	const revokeMutation = useRevokeIntegrationApiKeyMutation()
	const revealMutation = useRevealIntegrationApiKeyMutation()
	const updateMutation = useUpdateIntegrationApiKeyMutation()
	const rotateSecretMutation = useRotateIntegrationWebhookSecretMutation()

	const [createOpen, setCreateOpen] = React.useState(false)
	const [name, setName] = React.useState("")
	const [createSettings, setCreateSettings] =
		React.useState<PartnerSettingsDraft>(EMPTY_PARTNER_SETTINGS)
	const [editTarget, setEditTarget] = React.useState<AdminIntegrationApiKey | null>(null)
	const [editSettings, setEditSettings] =
		React.useState<PartnerSettingsDraft>(EMPTY_PARTNER_SETTINGS)
	const [shownSecret, setShownSecret] = React.useState<{ title: string; value: string } | null>(
		null
	)
	const [created, setCreated] = React.useState<AdminCreateIntegrationApiKeyResult | null>(null)
	const [revokeTarget, setRevokeTarget] = React.useState<AdminIntegrationApiKey | null>(null)
	const [testerApiKey, setTesterApiKey] = React.useState("")
	const [revealedById, setRevealedById] = React.useState<Record<string, string>>({})
	const [viewKey, setViewKey] = React.useState<{
		id: string
		name: string
		apiKey: string
	} | null>(null)

	const items = data?.items ?? []

	async function handleCreate(e: React.FormEvent) {
		e.preventDefault()
		const trimmed = name.trim()
		if (!trimmed) {
			toast.error("Name is required")
			return
		}
		if (createSettings.scopes.length === 0) {
			toast.error("Select at least one scope")
			return
		}
		const notarization = createSettings.scopes.includes("notarization")
		try {
			const result = await createMutation.mutateAsync({
				name: trimmed,
				scopes: createSettings.scopes,
				redirectUris: notarization ? parseRedirectUris(createSettings.redirectUrisText) : [],
				webhookUrl:
					notarization && createSettings.webhookUrl.trim()
						? createSettings.webhookUrl.trim()
						: undefined,
			})
			setCreated(result)
			setTesterApiKey(result.apiKey)
			setRevealedById(prev => ({ ...prev, [result.id]: result.apiKey }))
			setViewKey({ id: result.id, name: result.name, apiKey: result.apiKey })
			if (result.webhookSecret) {
				setShownSecret({
					title: `Webhook signing secret — ${result.name}`,
					value: result.webhookSecret,
				})
			}
			setName("")
			setCreateSettings(EMPTY_PARTNER_SETTINGS)
			setCreateOpen(false)
			toast.success("Integration API key created")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not create API key"))
		}
	}

	function openEdit(key: AdminIntegrationApiKey) {
		setEditTarget(key)
		setEditSettings({
			scopes: key.scopes,
			redirectUrisText: key.redirectUris.join("\n"),
			webhookUrl: key.webhookUrl ?? "",
			documentReturnUrl: key.documentReturnUrl ?? "",
			documentReturnApiKey: "",
		})
	}

	async function handleSaveEdit(e: React.FormEvent) {
		e.preventDefault()
		if (!editTarget) return
		if (editSettings.scopes.length === 0) {
			toast.error("Select at least one scope")
			return
		}
		const webhookUrl = editSettings.webhookUrl.trim()
		const documentReturnUrl = editSettings.documentReturnUrl.trim()
		const documentReturnApiKey = editSettings.documentReturnApiKey.trim()
		try {
			const updated = await updateMutation.mutateAsync({
				id: editTarget.id,
				scopes: editSettings.scopes,
				redirectUris: parseRedirectUris(editSettings.redirectUrisText),
				webhookUrl: webhookUrl || null,
				documentReturnUrl: documentReturnUrl || null,
				...(documentReturnApiKey ? { documentReturnApiKey } : {}),
			})
			if (updated.webhookUrl && !updated.hasWebhookSecret) {
				const rotated = await rotateSecretMutation.mutateAsync(updated.id)
				setShownSecret({
					title: `Webhook signing secret — ${updated.name}`,
					value: rotated.webhookSecret,
				})
			}
			setEditTarget(null)
			toast.success("Partner settings saved")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not save partner settings"))
		}
	}

	async function handleRotateSecret() {
		if (!editTarget) return
		try {
			const rotated = await rotateSecretMutation.mutateAsync(editTarget.id)
			setShownSecret({
				title: `New webhook signing secret — ${editTarget.name}`,
				value: rotated.webhookSecret,
			})
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not rotate webhook secret"))
		}
	}

	async function resolvePlaintext(key: AdminIntegrationApiKey): Promise<string | null> {
		const cached = revealedById[key.id]
		if (cached) return cached
		if (!key.hasRevealableKey) {
			toast.error(
				"This key was created before reveal support. Revoke it and create a new key to view/copy the full value."
			)
			return null
		}
		const result = await revealMutation.mutateAsync(key.id)
		setRevealedById(prev => ({ ...prev, [key.id]: result.apiKey }))
		setTesterApiKey(result.apiKey)
		return result.apiKey
	}

	async function handleReveal(key: AdminIntegrationApiKey) {
		try {
			const plaintext = await resolvePlaintext(key)
			if (!plaintext) return
			setViewKey({ id: key.id, name: key.name, apiKey: plaintext })
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not reveal API key"))
		}
	}

	async function handleCopy(key: AdminIntegrationApiKey) {
		try {
			const plaintext = await resolvePlaintext(key)
			if (!plaintext) return
			await navigator.clipboard.writeText(plaintext)
			toast.success("API key copied")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not copy API key"))
		}
	}

	async function handleRevoke() {
		if (!revokeTarget) return
		try {
			await revokeMutation.mutateAsync(revokeTarget.id)
			toast.success("API key revoked")
			setRevokeTarget(null)
			setRevealedById(prev => {
				const next = { ...prev }
				delete next[revokeTarget.id]
				return next
			})
			if (viewKey?.id === revokeTarget.id) setViewKey(null)
			if (testerApiKey.startsWith(revokeTarget.keyPrefix)) {
				setTesterApiKey("")
			}
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not revoke API key"))
		}
	}

	return (
		<div className="space-y-4">
			{created ? <CreatedKeyPanel result={created} onDismiss={() => setCreated(null)} /> : null}

			<FetchEnpsTester apiKey={testerApiKey} onApiKeyChange={setTesterApiKey} />

			<div className="flex items-center justify-between gap-3">
				<p className="text-muted-foreground text-sm">
					Create a key for partners; reveal or copy it anytime from the table.
				</p>
				<Button type="button" onClick={() => setCreateOpen(true)}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" />
					Create key
				</Button>
			</div>

			{isLoading ? (
				<div className="space-y-2">
					<Skeleton className="h-10 w-full" />
					<Skeleton className="h-10 w-full" />
					<Skeleton className="h-10 w-full" />
				</div>
			) : isError ? (
				<p className="text-destructive text-sm">
					{error instanceof Error ? error.message : "Failed to load API keys"}
				</p>
			) : items.length === 0 ? (
				<p className="text-muted-foreground text-sm">No integration API keys yet.</p>
			) : (
				<div className="overflow-x-auto rounded-md border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>API key</TableHead>
								<TableHead>Scopes</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Last used</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(key => (
								<TableRow key={key.id}>
									<TableCell className="font-medium">{key.name}</TableCell>
									<TableCell>
										<code className="text-xs">{key.keyPrefix}…</code>
										{!key.hasRevealableKey && !key.revokedAt ? (
											<p className="text-muted-foreground mt-1 text-[0.6875rem]">
												Not recoverable — create a new key
											</p>
										) : null}
									</TableCell>
									<TableCell className="text-muted-foreground text-xs">
										{key.scopes.join(", ")}
										{key.scopes.includes("notarization") ? (
											<p className="mt-1 text-[0.6875rem]">
												{key.redirectUris.length} redirect URI
												{key.redirectUris.length === 1 ? "" : "s"} ·{" "}
												{key.webhookUrl ? "webhook on" : "no webhook"}
											</p>
										) : null}
									</TableCell>
									<TableCell>
										<KeyStatusBadge apiKey={key} />
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{formatDateTime(key.lastUsedAt)}
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{formatDateTime(key.createdAt)}
									</TableCell>
									<TableCell className="text-right">
										<div className="flex justify-end gap-1">
											{!key.revokedAt ? (
												<>
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-8"
														aria-label="View API key"
														disabled={revealMutation.isPending}
														onClick={() => void handleReveal(key)}
													>
														<HugeiconsIcon icon={ViewIcon} className="size-4" />
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-8"
														aria-label="Copy API key"
														disabled={revealMutation.isPending}
														onClick={() => void handleCopy(key)}
													>
														<HugeiconsIcon icon={Copy01Icon} className="size-4" />
													</Button>
													<Button
														type="button"
														variant="outline"
														size="sm"
														onClick={() => openEdit(key)}
													>
														Settings
													</Button>
													<Button
														type="button"
														variant="outline"
														size="sm"
														onClick={() => setRevokeTarget(key)}
													>
														Revoke
													</Button>
												</>
											) : null}
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}

			<Dialog open={createOpen} onOpenChange={setCreateOpen}>
				<DialogContent>
					<form onSubmit={handleCreate}>
						<DialogHeader>
							<DialogTitle>Create integration API key</DialogTitle>
							<DialogDescription>
								The key is filled into Fetch ENPs and can be revealed or copied from the table
								later. Choose <code>notarization</code> for DMS partners.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-4 py-4">
							<div className="space-y-2">
								<Label htmlFor="integration-api-key-name">Name</Label>
								<Input
									id="integration-api-key-name"
									value={name}
									onChange={e => setName(e.target.value)}
									placeholder="Partner CRM sync"
									maxLength={120}
									autoFocus
								/>
							</div>
							<PartnerSettingsFields
								idPrefix="create-key"
								value={createSettings}
								onChange={setCreateSettings}
							/>
						</div>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
								Cancel
							</Button>
							<Button type="submit" disabled={createMutation.isPending}>
								{createMutation.isPending ? (
									<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
								) : null}
								Create
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(viewKey)}
				onOpenChange={open => {
					if (!open) setViewKey(null)
				}}
			>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>API key — {viewKey?.name}</DialogTitle>
						<DialogDescription>
							Full plaintext key. Copy it for external partners or paste into Fetch ENPs.
						</DialogDescription>
					</DialogHeader>
					<code className="bg-muted block max-h-40 overflow-auto rounded-md p-3 text-xs break-all">
						{viewKey?.apiKey}
					</code>
					<DialogFooter className="gap-2 sm:gap-0">
						<Button type="button" variant="outline" onClick={() => setViewKey(null)}>
							Close
						</Button>
						<Button
							type="button"
							onClick={async () => {
								if (!viewKey) return
								try {
									await navigator.clipboard.writeText(viewKey.apiKey)
									setTesterApiKey(viewKey.apiKey)
									toast.success("API key copied")
								} catch {
									toast.error("Could not copy API key")
								}
							}}
						>
							<HugeiconsIcon icon={Copy01Icon} className="size-4" />
							Copy
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(editTarget)}
				onOpenChange={open => {
					if (!open) setEditTarget(null)
				}}
			>
				<DialogContent className="sm:max-w-lg">
					<form onSubmit={handleSaveEdit}>
						<DialogHeader>
							<DialogTitle>Partner settings — {editTarget?.name}</DialogTitle>
							<DialogDescription>
								Client ID for <code>/connect</code>:{" "}
								<code className="break-all">{editTarget?.id}</code>
							</DialogDescription>
						</DialogHeader>
						<div className="py-4">
							<PartnerSettingsFields
								idPrefix="edit-key"
								value={editSettings}
								onChange={setEditSettings}
								documentReturn={{ hasApiKey: Boolean(editTarget?.hasDocumentReturnApiKey) }}
							/>
						</div>
						<DialogFooter className="gap-2 sm:justify-between sm:gap-0">
							{editTarget?.webhookUrl ? (
								<Button
									type="button"
									variant="ghost"
									disabled={rotateSecretMutation.isPending}
									onClick={() => void handleRotateSecret()}
								>
									{editTarget.hasWebhookSecret
										? "Rotate webhook secret"
										: "Generate webhook secret"}
								</Button>
							) : (
								<span />
							)}
							<div className="flex gap-2">
								<Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
									Cancel
								</Button>
								<Button type="submit" disabled={updateMutation.isPending}>
									{updateMutation.isPending ? (
										<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
									) : null}
									Save
								</Button>
							</div>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<SecretDialog secret={shownSecret} onClose={() => setShownSecret(null)} />

			<AlertDialog
				open={Boolean(revokeTarget)}
				onOpenChange={open => {
					if (!open) setRevokeTarget(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Revoke API key?</AlertDialogTitle>
						<AlertDialogDescription>
							{revokeTarget
								? `“${revokeTarget.name}” (${revokeTarget.keyPrefix}…) will stop working immediately.`
								: null}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction onClick={handleRevoke} disabled={revokeMutation.isPending}>
							Revoke
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
