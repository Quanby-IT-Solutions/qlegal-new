"use client"

import * as React from "react"
import {
	Alert02Icon,
	CancelCircleIcon,
	CheckmarkCircle01Icon,
	Clock01Icon,
	CourtHouseIcon,
	InformationCircleIcon,
	Loading03Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	AdminVerifyNpnCommissionSchema,
	normalizeNpnForLookup,
	NPN_COMMISSION_REGEX,
	ROLL_NUMBER_REGEX,
	type AdminVerifyNpnCommissionResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { useVerifyNpnCommissionMutation } from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import { formatManilaDateTimePht } from "@/features/enp-commission-certificate/lib/format-manila"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"
import {
	scStatusLabel,
	scStatusTone,
} from "@/features/enp-commission-certificate/lib/sc-status-pill"

type Panel =
	| { kind: "idle" }
	| { kind: "loading" }
	| { kind: "result"; result: AdminVerifyNpnCommissionResult }
	| { kind: "timeout" }
	| { kind: "unavailable" }
	| { kind: "rate_limited"; until: number }
	| { kind: "in_flight" }

const NOT_APPROVAL = "This check doesn't change platform approval."

/**
 * Superadmin-only Supreme Court NPN lookup (T-007 design §6). Read-only: it shows the SC status
 * word and when it was checked, nothing else. A late answer never lands on edited input: every
 * submit gets a request id, and editing either field aborts the request and clears the panel.
 */
export function NpnVerifyTool() {
	const verify = useVerifyNpnCommissionMutation()
	const [npn, setNpn] = React.useState("")
	const [roll, setRoll] = React.useState("")
	const [showRoll, setShowRoll] = React.useState(false)
	const [npnError, setNpnError] = React.useState<string | null>(null)
	const [rollError, setRollError] = React.useState<string | null>(null)
	const [panel, setPanel] = React.useState<Panel>({ kind: "idle" })
	const [now, setNow] = React.useState(() => Date.now())
	const requestId = React.useRef(0)
	const controller = React.useRef<AbortController | null>(null)
	const rollRef = React.useRef<HTMLInputElement>(null)
	const ids = React.useId()

	const cancelInFlight = () => {
		requestId.current += 1
		controller.current?.abort()
		controller.current = null
	}

	React.useEffect(() => () => controller.current?.abort(), [])

	React.useEffect(() => {
		if (showRoll) rollRef.current?.focus()
	}, [showRoll])

	const waitSeconds =
		panel.kind === "rate_limited" ? Math.max(0, Math.ceil((panel.until - now) / 1000)) : 0
	React.useEffect(() => {
		if (panel.kind !== "rate_limited") return
		const timer = window.setInterval(() => setNow(Date.now()), 1000)
		return () => window.clearInterval(timer)
	}, [panel.kind])
	React.useEffect(() => {
		if (panel.kind === "rate_limited" && waitSeconds === 0) setPanel({ kind: "idle" })
	}, [panel.kind, waitSeconds])

	const loading = panel.kind === "loading"
	const coolingDown = panel.kind === "rate_limited" && waitSeconds > 0

	const onNpnChange = (value: string) => {
		cancelInFlight()
		setNpn(value)
		setNpnError(null)
		setRoll("")
		setRollError(null)
		setShowRoll(false)
		if (panel.kind !== "rate_limited") setPanel({ kind: "idle" })
	}

	const onRollChange = (value: string) => {
		cancelInFlight()
		setRoll(value)
		setRollError(null)
		if (panel.kind !== "rate_limited" && panel.kind !== "result") setPanel({ kind: "idle" })
		if (panel.kind === "result" && panel.result.kind !== "needs_roll") setPanel({ kind: "idle" })
	}

	const submit = (event: React.FormEvent) => {
		event.preventDefault()
		event.stopPropagation()
		if (loading || coolingDown) return
		const normalized = normalizeNpnForLookup(npn)
		if (!NPN_COMMISSION_REGEX.test(normalized)) {
			setNpnError("Enter an NPN like NPN-2025-012345 or 2019-12.")
			return
		}
		const rollTrimmed = roll.trim()
		if (showRoll && !ROLL_NUMBER_REGEX.test(rollTrimmed)) {
			setRollError("Use 1 to 6 digits.")
			return
		}
		const parsed = AdminVerifyNpnCommissionSchema.safeParse({
			npn: normalized,
			...(showRoll ? { rollNo: rollTrimmed } : {}),
		})
		if (!parsed.success) {
			setNpnError("Enter an NPN like NPN-2025-012345 or 2019-12.")
			return
		}
		cancelInFlight()
		const id = requestId.current
		const abort = new AbortController()
		controller.current = abort
		setPanel({ kind: "loading" })
		verify.mutate(
			{ input: parsed.data, signal: abort.signal },
			{
				onSuccess: result => {
					if (requestId.current !== id) return
					controller.current = null
					setPanel({ kind: "result", result })
					if (result.kind === "needs_roll") setShowRoll(true)
				},
				onError: error => {
					if (requestId.current !== id || abort.signal.aborted) return
					controller.current = null
					const { code, data } = readOrpcErrorInfo(error)
					if (code === "TOO_MANY_REQUESTS") {
						const seconds =
							typeof data?.retryAfterSeconds === "number" && data.retryAfterSeconds > 0
								? data.retryAfterSeconds
								: 60
						const at = Date.now()
						setNow(at)
						setPanel({ kind: "rate_limited", until: at + seconds * 1000 })
					} else if (code === "CONFLICT") {
						setPanel({ kind: "in_flight" })
					} else if (code === "TIMEOUT") {
						setPanel({ kind: "timeout" })
					} else if (code === "BAD_REQUEST") {
						setPanel({ kind: "idle" })
						setNpnError("Enter an NPN like NPN-2025-012345 or 2019-12.")
					} else {
						setPanel({ kind: "unavailable" })
					}
				},
			}
		)
	}

	// A fragment: in the toolbar's wrapping flex row the form sits between Search and Status, and
	// the panel (`order-last basis-full`) drops below the whole toolbar.
	return (
		<>
			<form
				id={`${ids}-form`}
				role="search"
				aria-label="Verify NPN with Supreme Court"
				onSubmit={submit}
				noValidate
				className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-end md:border-l md:pl-4"
			>
				<div className="space-y-1">
					<Label htmlFor={`${ids}-npn`} className="text-xs">
						<HugeiconsIcon
							icon={CourtHouseIcon}
							className="text-primary size-4"
							strokeWidth={1.8}
						/>
						Verify NPN with Supreme Court
					</Label>
					<Input
						id={`${ids}-npn`}
						value={npn}
						onChange={event => onNpnChange(event.target.value)}
						placeholder="NPN-2025-012345"
						autoComplete="off"
						spellCheck={false}
						inputMode="text"
						disabled={loading}
						aria-invalid={npnError ? true : undefined}
						aria-describedby={npnError ? `${ids}-npn-error` : undefined}
						className="border-muted-foreground/60 h-10 w-full rounded-xl md:w-52"
					/>
					{npnError ? (
						<p
							id={`${ids}-npn-error`}
							className="text-xs font-medium text-red-700 dark:text-red-300"
						>
							{npnError}
						</p>
					) : null}
				</div>
				{showRoll ? (
					<div className="space-y-1">
						<Label htmlFor={`${ids}-roll`} className="text-xs">
							Roll Number (required)
						</Label>
						<Input
							id={`${ids}-roll`}
							ref={rollRef}
							value={roll}
							onChange={event => onRollChange(event.target.value)}
							placeholder="e.g. 65432"
							inputMode="numeric"
							autoComplete="off"
							disabled={loading}
							aria-invalid={rollError ? true : undefined}
							aria-describedby={rollError ? `${ids}-roll-error` : undefined}
							className="border-muted-foreground/60 h-10 w-full rounded-xl md:w-36"
						/>
						{rollError ? (
							<p
								id={`${ids}-roll-error`}
								className="text-xs font-medium text-red-700 dark:text-red-300"
							>
								{rollError}
							</p>
						) : null}
					</div>
				) : null}
				<Button
					type="submit"
					variant="outline"
					disabled={loading || coolingDown}
					className="h-10 rounded-xl"
				>
					{loading ? (
						<>
							<HugeiconsIcon
								icon={Loading03Icon}
								data-icon="inline-start"
								className="motion-safe:animate-spin"
								strokeWidth={1.8}
							/>
							Checking…
						</>
					) : coolingDown ? (
						`Verify (${waitSeconds} s)`
					) : (
						"Verify"
					)}
				</Button>
			</form>
			<div
				role="status"
				aria-live="polite"
				className="order-last max-w-3xl basis-full empty:hidden"
			>
				<NpnPanel
					panel={panel}
					formId={`${ids}-form`}
					waitSeconds={waitSeconds}
					onTryAnotherRoll={() => {
						setRoll("")
						setShowRoll(true)
						setPanel({ kind: "idle" })
						rollRef.current?.focus()
					}}
				/>
			</div>
		</>
	)
}

function PanelBox({
	icon,
	iconClassName,
	title,
	children,
}: {
	icon: typeof Clock01Icon
	iconClassName?: string
	title: React.ReactNode
	children?: React.ReactNode
}) {
	return (
		<div className="bg-muted/40 flex gap-3 rounded-xl border p-4 text-sm">
			<HugeiconsIcon
				icon={icon}
				className={cn("mt-0.5 size-5 shrink-0", iconClassName ?? "text-muted-foreground")}
				strokeWidth={1.8}
			/>
			<div className="min-w-0 space-y-1">
				<div className="text-foreground flex flex-wrap items-center gap-2 font-medium">{title}</div>
				{children}
			</div>
		</div>
	)
}

export function ScStatusPill({ status }: { status: string }) {
	const tone = scStatusTone(status)
	const label = scStatusLabel(status)
	if (tone === "neutral") {
		return (
			<Badge variant="secondary" data-tone="neutral">
				{label}
			</Badge>
		)
	}
	return (
		<Badge
			variant="outline"
			data-tone={tone}
			className={cn(
				"border-transparent",
				tone === "ready"
					? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-500"
					: "bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400"
			)}
		>
			<HugeiconsIcon
				icon={tone === "ready" ? CheckmarkCircle01Icon : CancelCircleIcon}
				data-icon="inline-start"
				strokeWidth={1.8}
			/>
			{label}
		</Badge>
	)
}

function NpnPanel({
	panel,
	formId,
	waitSeconds,
	onTryAnotherRoll,
}: {
	panel: Panel
	formId: string
	waitSeconds: number
	onTryAnotherRoll: () => void
}) {
	const muted = "text-muted-foreground"
	switch (panel.kind) {
		case "idle":
			return null
		case "loading":
			return (
				<PanelBox icon={Loading03Icon} title="Checking with the Supreme Court…">
					<p className={muted}>This can take up to 20 seconds. The table below stays as it is.</p>
				</PanelBox>
			)
		case "timeout":
			return (
				<PanelBox
					icon={Clock01Icon}
					iconClassName="text-amber-700 dark:text-amber-400"
					title="The Supreme Court didn't respond in time"
				>
					<p className={muted}>
						We stopped waiting after 20 seconds. Nothing was changed. Try again.
					</p>
					<Button type="submit" form={formId} size="sm" variant="outline" className="mt-1">
						Try again
					</Button>
				</PanelBox>
			)
		case "unavailable":
			return (
				<PanelBox
					icon={Alert02Icon}
					iconClassName="text-amber-700 dark:text-amber-400"
					title="Supreme Court check is unavailable"
				>
					<p className={muted}>
						The service can&apos;t be reached right now. Nothing was changed. Try again later; if it
						keeps failing, tell the platform team.
					</p>
				</PanelBox>
			)
		case "rate_limited":
			return (
				<PanelBox icon={Clock01Icon} title="Too many checks">
					<p className={muted}>
						You can check again in {waitSeconds} seconds. Superadmins can run 10 checks a minute.
					</p>
				</PanelBox>
			)
		case "in_flight":
			return (
				<PanelBox icon={Clock01Icon} title="A check is already running">
					<p className={muted}>Wait for it to finish, then try again.</p>
				</PanelBox>
			)
		case "result": {
			const result = panel.result
			switch (result.kind) {
				case "verified_status":
					return (
						<PanelBox
							icon={CourtHouseIcon}
							iconClassName="text-primary"
							title={
								<>
									Supreme Court status: <ScStatusPill status={result.scStatus} />
								</>
							}
						>
							<p className={muted}>
								Checked {formatManilaDateTimePht(result.checkedAt)}. {NOT_APPROVAL}
							</p>
						</PanelBox>
					)
				case "needs_roll":
					return (
						<PanelBox icon={InformationCircleIcon} title="Roll Number needed">
							<p className={muted}>
								The Supreme Court checks the NPN and Roll Number together. Enter the Roll Number,
								then select Verify.
							</p>
						</PanelBox>
					)
				case "invalid_pair":
					return (
						<PanelBox
							icon={InformationCircleIcon}
							title="No match for this NPN and Roll Number combination"
						>
							<p className={muted}>
								The Supreme Court found no record for this pair. This doesn&apos;t prove the NPN
								doesn&apos;t exist: the Roll Number may be different.
							</p>
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="mt-1"
								onClick={onTryAnotherRoll}
							>
								Try another Roll Number
							</Button>
						</PanelBox>
					)
				case "unknown":
					return (
						<PanelBox icon={InformationCircleIcon} title="Status unclear">
							<p className={muted}>
								The Supreme Court replied, but the status couldn&apos;t be read. This is not a match
								or a non-match. Try again later.
							</p>
						</PanelBox>
					)
			}
		}
	}
	return null
}
