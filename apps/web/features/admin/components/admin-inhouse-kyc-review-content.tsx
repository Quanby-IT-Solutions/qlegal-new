"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/core/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { apiBase, readErrorMessage } from "@/features/kyc/lib/inhouse-kyc"

type CaseItem = {
	id: string
	transactionId: string
	state: string
	user: { id: string; name: string | null; email: string | null }
	idType: string | null
	engineDecision: string | null
	reasons: string[]
	flags: string[]
	capturedVia: string
	lastReview: { decision: string; reviewerType: string; at: string } | null
	createdAt: string
}

type CaseDetail = {
	id: string
	transactionId: string
	state: string
	user: { id: string; name: string | null; email: string | null }
	capturedVia: string
	engine: {
		decision: string | null
		reasons: string[]
		flags: string[]
		idType: string | null
		expiryDate: string | null
		faceMatch: Record<string, unknown> | null
		liveness: Record<string, unknown> | null
		quality: Record<string, { ok: boolean; issues: string[]; warnings: string[] }> | null
		tamper: { flagged: string[]; infoOnly: string[] } | null
		back: { provided: boolean; qrFound: boolean | null; barcodeFound: boolean | null } | null
		classifier: { label: string; prob: number | null; used: boolean } | null
	}
	extracted: Record<string, string>
	images: { idFront: boolean; idBack: boolean; selfie: boolean }
	reviewHistory: { action: string; decision: string; reviewerType: string; reviewer: string; reason: string; at: string }[]
	createdAt: string
}

const BASE = () => apiBase() + "/v1/admin/inhouse-kyc"

const REASON_CODES: { code: string; label: string }[] = [
	{ code: "id_valid", label: "ID valid" },
	{ code: "face_match_ok", label: "Face matches" },
	{ code: "liveness_ok", label: "Live selfie" },
	{ code: "id_expired", label: "ID expired" },
	{ code: "id_unreadable", label: "ID unreadable" },
	{ code: "id_not_accepted", label: "ID not accepted" },
	{ code: "face_mismatch", label: "Face mismatch" },
	{ code: "liveness_failed", label: "Not a live selfie" },
	{ code: "screen_recapture", label: "Photo of a screen" },
	{ code: "photocopy", label: "Photocopy" },
	{ code: "tampered", label: "Tampered" },
	{ code: "wrong_side", label: "Wrong side of ID" },
	{ code: "other", label: "Other" },
]

const STATE_BADGE: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	review: "secondary",
	approved: "default",
	declined: "destructive",
	retake: "outline",
	error: "outline",
	started: "outline",
}

function fmt(iso: string) {
	return new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
}

function num(v: unknown): string {
	return typeof v === "number" ? v.toFixed(2) : "–"
}

export function AdminInhouseKycReviewContent() {
	const [state, setState] = React.useState<"review" | "decided" | "all">("review")
	const [items, setItems] = React.useState<CaseItem[]>([])
	const [open, setOpen] = React.useState(0)
	const [loading, setLoading] = React.useState(true)
	const [selected, setSelected] = React.useState<string | null>(null)
	const [stats, setStats] = React.useState<Record<string, unknown> | null>(null)

	const load = React.useCallback(async () => {
		setLoading(true)
		try {
			const res = await fetch(BASE() + "/reviews?state=" + state + "&limit=100", { credentials: "include" })
			if (!res.ok) throw new Error(await readErrorMessage(res))
			const body = (await res.json()) as { openReviews: number; items: CaseItem[] }
			setItems(body.items)
			setOpen(body.openReviews)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not load cases")
		} finally {
			setLoading(false)
		}
	}, [state])

	React.useEffect(() => {
		void load()
	}, [load])

	React.useEffect(() => {
		fetch(BASE() + "/stats?days=7", { credentials: "include" })
			.then(r => (r.ok ? r.json() : null))
			.then(b => setStats(b as Record<string, unknown> | null))
			.catch(() => undefined)
	}, [])

	const engine = (stats?.engine ?? null) as {
		engine_total?: number
		rates?: Record<string, number | null>
		corrections?: number
		labels?: number
		alerts?: { review_rate_high?: boolean }
	} | null

	return (
		<div className="space-y-4">
			<div className="grid gap-3 sm:grid-cols-4">
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Waiting for review</CardDescription>
						<CardTitle className="text-2xl">{open}</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Engine decisions (7 days)</CardDescription>
						<CardTitle className="text-2xl">{engine?.engine_total ?? "–"}</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Approve / decline / review</CardDescription>
						<CardTitle className="text-base">
							{engine?.rates
								? ["approved", "declined", "review"]
										.map(k => Math.round(100 * (engine.rates?.[k] ?? 0)) + "%")
										.join(" / ")
								: "–"}
						</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Reviewer labels / corrections</CardDescription>
						<CardTitle className="text-base">
							{engine ? (engine.labels ?? 0) + " / " + (engine.corrections ?? 0) : "–"}
							{engine?.alerts?.review_rate_high ? " · review rate high" : ""}
						</CardTitle>
					</CardHeader>
				</Card>
			</div>

			<Tabs value={state} onValueChange={v => setState(v as "review" | "decided" | "all")}>
				<TabsList>
					<TabsTrigger value="review">Needs review</TabsTrigger>
					<TabsTrigger value="decided">Decided</TabsTrigger>
					<TabsTrigger value="all">All</TabsTrigger>
				</TabsList>
			</Tabs>

			<Card>
				<CardContent className="p-0">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Submitted</TableHead>
								<TableHead>User</TableHead>
								<TableHead>ID type</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Why</TableHead>
								<TableHead />
							</TableRow>
						</TableHeader>
						<TableBody>
							{loading ? (
								<TableRow>
									<TableCell colSpan={6}>Loading…</TableCell>
								</TableRow>
							) : items.length === 0 ? (
								<TableRow>
									<TableCell colSpan={6} className="text-muted-foreground">
										No cases.
									</TableCell>
								</TableRow>
							) : (
								items.map(c => (
									<TableRow key={c.id}>
										<TableCell className="whitespace-nowrap text-xs">{fmt(c.createdAt)}</TableCell>
										<TableCell className="text-xs">
											<div className="font-medium">{c.user.name}</div>
											<div className="text-muted-foreground">{c.user.email}</div>
										</TableCell>
										<TableCell className="text-xs">{c.idType ?? "–"}</TableCell>
										<TableCell>
											<Badge variant={STATE_BADGE[c.state] ?? "outline"}>{c.state}</Badge>
											{c.lastReview && (
												<div className="text-muted-foreground mt-1 text-[11px]">by {c.lastReview.reviewerType}</div>
											)}
										</TableCell>
										<TableCell className="max-w-xs text-xs">{c.reasons.slice(0, 2).join("; ")}</TableCell>
										<TableCell>
											<Button size="sm" variant="outline" onClick={() => setSelected(c.id)}>
												Open
											</Button>
										</TableCell>
									</TableRow>
								))
							)}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			{selected && (
				<CaseDialog
					id={selected}
					onClose={() => setSelected(null)}
					onDecided={() => {
						setSelected(null)
						void load()
					}}
				/>
			)}
		</div>
	)
}

function CaseDialog(props: { id: string; onClose: () => void; onDecided: () => void }) {
	const [d, setD] = React.useState<CaseDetail | null>(null)
	const [reason, setReason] = React.useState("")
	const [codes, setCodes] = React.useState<string[]>([])
	const [busy, setBusy] = React.useState(false)

	React.useEffect(() => {
		fetch(BASE() + "/reviews/" + encodeURIComponent(props.id), { credentials: "include" })
			.then(async r => {
				if (!r.ok) throw new Error(await readErrorMessage(r))
				return (await r.json()) as CaseDetail
			})
			.then(setD)
			.catch(e => toast.error(e instanceof Error ? e.message : "Could not load the case"))
	}, [props.id])

	const decide = async (decision: "approve" | "decline") => {
		if (!d) return
		const correction = d.state !== "review"
		if (correction && !window.confirm("This case was already " + d.state + ". Record a correction to " + decision + "?")) return
		setBusy(true)
		try {
			const res = await fetch(BASE() + "/reviews/" + encodeURIComponent(d.id) + "/decision", {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ decision, reason, reasonCodes: codes, correction }),
			})
			if (!res.ok) throw new Error(await readErrorMessage(res))
			const out = (await res.json()) as { state: string; identityStatus: string; trainingLabelStored: boolean }
			toast.success(
				"Case " + out.state + ". Identity: " + out.identityStatus + (out.trainingLabelStored ? ". Saved for training." : ".")
			)
			props.onDecided()
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save the decision")
		} finally {
			setBusy(false)
		}
	}

	const img = (slot: string) => BASE() + "/reviews/" + encodeURIComponent(props.id) + "/image/" + slot

	return (
		<div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4">
			<div role="dialog" aria-modal="true" className="bg-background w-full max-w-4xl space-y-4 rounded-lg border p-5 shadow-xl">
				<div className="flex items-start justify-between">
					<div>
						<h2 className="text-lg font-semibold">In-house eKYC case</h2>
						{d && (
							<p className="text-muted-foreground text-xs">
								{d.user.name} · {d.user.email} · {fmt(d.createdAt)} · captured on {d.capturedVia}
							</p>
						)}
					</div>
					<button type="button" aria-label="Close" className="text-xl" onClick={props.onClose}>
						×
					</button>
				</div>
				{!d ? (
					<p className="text-sm">Loading…</p>
				) : (
					<>
						<div className="grid gap-3 sm:grid-cols-3">
							{(["idFront", "idBack", "selfie"] as const).map(k =>
								d.images[k] ? (
									<a key={k} href={img(k === "idFront" ? "id-front" : k === "idBack" ? "id-back" : "selfie")} target="_blank" rel="noreferrer">
										{/* eslint-disable-next-line @next/next/no-img-element */}
										<img
											src={img(k === "idFront" ? "id-front" : k === "idBack" ? "id-back" : "selfie")}
											alt={k}
											className="max-h-64 w-full rounded border object-contain"
										/>
										<span className="text-muted-foreground text-xs">
											{k === "idFront" ? "ID front" : k === "idBack" ? "ID back" : "Selfie"}
										</span>
									</a>
								) : (
									<div key={k} className="bg-muted text-muted-foreground flex h-40 items-center justify-center rounded text-xs">
										No {k === "idFront" ? "ID front" : k === "idBack" ? "ID back" : "selfie"}
									</div>
								)
							)}
						</div>
						<div className="grid gap-3 text-sm sm:grid-cols-2">
							<div className="space-y-1">
								<div>
									<b>Status:</b> {d.state} (engine: {d.engine.decision ?? "–"})
								</div>
								<div>
									<b>ID type:</b> {d.engine.idType ?? "–"}
									{d.engine.classifier
										? " · image model: " + d.engine.classifier.label + " " + num(d.engine.classifier.prob) + (d.engine.classifier.used ? " (used)" : "")
										: ""}
								</div>
								<div>
									<b>Expiry:</b> {d.engine.expiryDate ?? "not read"}
								</div>
								<div>
									<b>Face match:</b> {num(d.engine.faceMatch?.["score"])} ({String(d.engine.faceMatch?.["band"] ?? "–")}) ·{" "}
									<b>Liveness:</b> {num(d.engine.liveness?.["score"])}
								</div>
								<div>
									<b>Recapture/copy/tamper:</b>{" "}
									{d.engine.tamper?.flagged?.length ? d.engine.tamper.flagged.join(", ") : "none flagged"}
									{d.engine.tamper?.infoOnly?.length ? " (info: " + d.engine.tamper.infoOnly.join(", ") + ")" : ""}
								</div>
								<div>
									<b>Photo quality:</b>{" "}
									{d.engine.quality
										? Object.entries(d.engine.quality)
												.map(([k, v]) => k + ": " + (v.issues.length ? v.issues.join(", ") : "ok"))
												.join(" · ")
										: "–"}
								</div>
								{d.engine.back?.provided && (
									<div>
										<b>Back:</b> QR {d.engine.back.qrFound ? "found" : "not found"}
									</div>
								)}
							</div>
							<div className="space-y-1">
								<b>Engine reasons</b>
								<ul className="list-disc pl-5 text-xs">
									{d.engine.reasons.map(r => (
										<li key={r}>{r}</li>
									))}
								</ul>
								<b>Read from the ID</b>
								<ul className="text-xs">
									{Object.entries(d.extracted).map(([k, v]) => (
										<li key={k}>
											{k}: {v}
										</li>
									))}
								</ul>
							</div>
						</div>
						{d.reviewHistory.length > 0 && (
							<div className="text-xs">
								<b>History</b>
								<ul className="list-disc pl-5">
									{d.reviewHistory.map(h => (
										<li key={h.at}>
											{fmt(h.at)}: {h.action} → {h.decision} by {h.reviewerType} ({h.reason})
										</li>
									))}
								</ul>
							</div>
						)}
						{d.state !== "retake" && d.state !== "error" && d.state !== "started" && (
							<div className="space-y-2 border-t pt-3">
								<div className="flex flex-wrap gap-2">
									{REASON_CODES.map(rc => (
										<label key={rc.code} className="flex items-center gap-1 text-xs">
											<input
												type="checkbox"
												checked={codes.includes(rc.code)}
												onChange={e =>
													setCodes(c => (e.target.checked ? [...c, rc.code] : c.filter(x => x !== rc.code)))
												}
											/>
											{rc.label}
										</label>
									))}
								</div>
								<textarea
									className="bg-background w-full rounded border p-2 text-sm"
									rows={2}
									placeholder="Reason (required, stored with the decision and used for training)"
									value={reason}
									onChange={e => setReason(e.target.value)}
								/>
								<div className="flex gap-2">
									<Button disabled={busy || reason.trim().length < 3} onClick={() => void decide("approve")}>
										{d.state === "review" ? "Approve" : "Correct to approved"}
									</Button>
									<Button
										variant="destructive"
										disabled={busy || reason.trim().length < 3}
										onClick={() => void decide("decline")}
									>
										{d.state === "review" ? "Decline" : "Correct to declined"}
									</Button>
								</div>
							</div>
						)}
					</>
				)}
			</div>
		</div>
	)
}
