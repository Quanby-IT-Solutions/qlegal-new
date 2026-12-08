"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	AdminSaveManualIdentityInputSchema,
	manilaTodayYmd,
	MANUAL_ID_DEFAULT_REASON,
	MANUAL_ID_ISSUING_AUTHORITY,
	MANUAL_ID_TYPE_LABELS,
	MANUAL_ID_TYPE_OTHER,
	type AdminManualIdentityRecord,
	type AdminManualIdentitySummary,
	type AdminSaveManualIdentityInput,
	type AdminUser,
	type ManualIdTypeOption,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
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
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { useIsMobile } from "@/core/hooks/use-mobile"
import {
	useAdminUserManualIdentityQuery,
	useSaveUserManualIdentityMutation,
} from "@/features/admin/api/admin.hooks"
import {
	MANUAL_ID_IMAGE_ACCEPT,
	uploadManualIdImage,
	validateManualIdImage,
} from "@/features/admin/lib/upload-manual-id-image"

/** One side of the ID: a stored image, a newly picked file, or nothing. */
type ImageSlot =
	| { kind: "none" }
	| { kind: "stored"; fileObjectId: string; url: string }
	| { kind: "picked"; file: File; previewUrl: string }

type FormState = {
	reason: string
	idType: ManualIdTypeOption | ""
	idTypeOther: string
	idNumber: string
	dateOfIssue: string
	placeOfIssue: string
	expiryKind: "dated" | "none"
	validUntil: string
	dateOfBirth: string
	notes: string
	skipLiveness: boolean
}

type FieldErrors = Partial<Record<keyof FormState | "front" | "back", string>>

const EMPTY_FORM: FormState = {
	reason: MANUAL_ID_DEFAULT_REASON,
	idType: "",
	idTypeOther: "",
	idNumber: "",
	dateOfIssue: "",
	placeOfIssue: "",
	expiryKind: "dated",
	validUntil: "",
	dateOfBirth: "",
	notes: "",
	skipLiveness: true,
}

function formFromRecord(record: AdminManualIdentityRecord): FormState {
	return {
		reason: record.reason || MANUAL_ID_DEFAULT_REASON,
		idType: record.idType,
		idTypeOther: record.idTypeOther ?? "",
		idNumber: record.idNumber,
		dateOfIssue: record.dateOfIssue,
		placeOfIssue: record.placeOfIssue,
		expiryKind: record.expiryKind,
		validUntil: record.validUntil ?? "",
		dateOfBirth: record.dateOfBirth ?? "",
		notes: record.notes ?? "",
		skipLiveness: true,
	}
}

function storedSlot(image: AdminManualIdentityRecord["front"]): ImageSlot {
	return image
		? { kind: "stored", fileObjectId: image.fileObjectId, url: image.url }
		: { kind: "none" }
}

const HV_STATUS_LABEL: Record<string, string> = {
	started: "started, not finished",
	success: "passed",
	fail: "failed",
	needs_review: "in review",
}

function formatDateTime(iso: string): string {
	return new Date(iso).toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short",
	})
}

/** Build the save input; images use placeholders so the form can be checked before uploading. */
export function manualIdInputFromForm(args: {
	userId: string
	form: FormState
	frontFileObjectId: string
	backFileObjectId: string | undefined
}): AdminSaveManualIdentityInput {
	const { form } = args
	return {
		userId: args.userId,
		idType: (form.idType || "") as ManualIdTypeOption,
		idTypeOther: form.idType === MANUAL_ID_TYPE_OTHER ? form.idTypeOther : undefined,
		idNumber: form.idNumber,
		dateOfIssue: form.dateOfIssue,
		placeOfIssue: form.placeOfIssue,
		expiryKind: form.expiryKind,
		validUntil: form.expiryKind === "dated" && form.validUntil ? form.validUntil : undefined,
		dateOfBirth: form.dateOfBirth || undefined,
		reason: form.reason,
		notes: form.notes.trim() ? form.notes : undefined,
		frontFileObjectId: args.frontFileObjectId,
		backFileObjectId: args.backFileObjectId,
		skipLiveness: form.skipLiveness,
	}
}

function fieldErrorsFromIssues(
	issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>
): FieldErrors {
	const out: FieldErrors = {}
	for (const issue of issues) {
		const key = String(issue.path[0] ?? "")
		const field = (
			key === "frontFileObjectId" ? "front" : key === "backFileObjectId" ? "back" : key
		) as keyof FieldErrors
		if (!out[field]) {
			out[field] = field === "idType" ? "Choose the ID type." : issue.message
		}
	}
	return out
}

function FieldError({ message }: { message?: string }) {
	if (!message) return null
	return <p className="text-destructive text-xs">{message}</p>
}

function ImagePicker({
	id,
	label,
	optional,
	slot,
	error,
	disabled,
	onPick,
	onClear,
}: {
	id: string
	label: string
	optional?: boolean
	slot: ImageSlot
	error?: string
	disabled: boolean
	onPick: (file: File) => void
	onClear?: () => void
}) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const preview =
		slot.kind === "stored" ? slot.url : slot.kind === "picked" ? slot.previewUrl : null
	return (
		<div className="flex flex-col gap-1.5">
			<Label htmlFor={id}>
				{label}
				{optional ? <span className="text-muted-foreground font-normal"> (optional)</span> : null}
			</Label>
			<div className="border-input flex min-h-28 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-center">
				{preview ? (
					// eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL / blob preview
					<img src={preview} alt={label} className="max-h-32 rounded-md object-contain" />
				) : (
					<p className="text-muted-foreground text-xs">JPEG, PNG or WebP, up to 10 MB</p>
				)}
				<div className="flex flex-wrap justify-center gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() => inputRef.current?.click()}
					>
						{preview ? "Replace image" : "Choose image"}
					</Button>
					{preview && onClear ? (
						<Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onClear}>
							Remove
						</Button>
					) : null}
				</div>
				<input
					ref={inputRef}
					id={id}
					type="file"
					accept={MANUAL_ID_IMAGE_ACCEPT}
					className="sr-only"
					disabled={disabled}
					onChange={event => {
						const file = event.target.files?.[0]
						event.target.value = ""
						if (file) onPick(file)
					}}
				/>
			</div>
			<FieldError message={error} />
		</div>
	)
}

function ManualIdForm({
	user,
	summary,
	form,
	setForm,
	front,
	back,
	setFront,
	setBack,
	errors,
	busy,
}: {
	user: AdminUser
	summary: AdminManualIdentitySummary | undefined
	form: FormState
	setForm: React.Dispatch<React.SetStateAction<FormState>>
	front: ImageSlot
	back: ImageSlot
	setFront: (slot: ImageSlot) => void
	setBack: (slot: ImageSlot) => void
	errors: FieldErrors
	busy: boolean
}) {
	const today = manilaTodayYmd()
	const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
		setForm(prev => ({ ...prev, [key]: value }))

	const pick = (side: "front" | "back") => (file: File) => {
		const err = validateManualIdImage(file)
		if (err) {
			toast.error(err)
			return
		}
		const slot: ImageSlot = { kind: "picked", file, previewUrl: URL.createObjectURL(file) }
		if (side === "front") setFront(slot)
		else setBack(slot)
	}

	const onTypeChange = (value: string) => {
		const next = value as ManualIdTypeOption | ""
		setForm(prev => {
			const prevAuthority = prev.idType ? (MANUAL_ID_ISSUING_AUTHORITY[prev.idType] ?? "") : ""
			const nextAuthority = next ? (MANUAL_ID_ISSUING_AUTHORITY[next] ?? "") : ""
			const keepPlace = prev.placeOfIssue.trim() && prev.placeOfIssue !== prevAuthority
			return {
				...prev,
				idType: next,
				placeOfIssue: keepPlace ? prev.placeOfIssue : nextAuthority,
			}
		})
	}

	const manual = summary?.manual
	const lastHv = summary?.latestHyperverge

	return (
		<div className="flex flex-col gap-4">
			<div className="bg-muted/50 flex flex-col gap-1 rounded-lg p-3 text-xs">
				<p className="text-sm font-medium">{user.name}</p>
				<p className="text-muted-foreground">{user.email}</p>
				<p className="text-muted-foreground">
					Identity:{" "}
					<span className="capitalize">{summary?.identityStatus ?? user.identityStatus}</span>
					{lastHv
						? ` · Last HyperVerge attempt ${HV_STATUS_LABEL[lastHv.status] ?? lastHv.status} on ${formatDateTime(lastHv.at)}`
						: " · No HyperVerge attempt"}
				</p>
				{manual ? (
					<p className="text-muted-foreground">
						Current manual ID recorded
						{manual.verifiedByName ? ` by ${manual.verifiedByName}` : ""} on{" "}
						{formatDateTime(manual.verifiedAt)}. Saving replaces it.
					</p>
				) : null}
			</div>

			<div className="flex flex-col gap-1.5">
				<Label htmlFor="manual-id-reason">Reason</Label>
				<Input
					id="manual-id-reason"
					value={form.reason}
					maxLength={200}
					disabled={busy}
					onChange={event => set("reason", event.target.value)}
				/>
				<FieldError message={errors.reason} />
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<ImagePicker
					id="manual-id-front"
					label="Front of ID"
					slot={front}
					error={errors.front}
					disabled={busy}
					onPick={pick("front")}
				/>
				<ImagePicker
					id="manual-id-back"
					label="Back of ID"
					optional
					slot={back}
					error={errors.back}
					disabled={busy}
					onPick={pick("back")}
					onClear={() => setBack({ kind: "none" })}
				/>
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="manual-id-type">ID type</Label>
					<NativeSelect
						id="manual-id-type"
						className="w-full"
						value={form.idType}
						disabled={busy}
						onChange={event => onTypeChange(event.target.value)}
					>
						<NativeSelectOption value="">Choose ID type</NativeSelectOption>
						{MANUAL_ID_TYPE_LABELS.map(label => (
							<NativeSelectOption key={label} value={label}>
								{label}
							</NativeSelectOption>
						))}
						<NativeSelectOption value={MANUAL_ID_TYPE_OTHER}>Other</NativeSelectOption>
					</NativeSelect>
					<FieldError message={errors.idType} />
				</div>
				{form.idType === MANUAL_ID_TYPE_OTHER ? (
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="manual-id-type-other">ID type name</Label>
						<Input
							id="manual-id-type-other"
							value={form.idTypeOther}
							maxLength={120}
							placeholder="e.g. Barangay ID"
							disabled={busy}
							onChange={event => set("idTypeOther", event.target.value)}
						/>
						<FieldError message={errors.idTypeOther} />
					</div>
				) : null}
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="manual-id-number">ID number</Label>
					<Input
						id="manual-id-number"
						value={form.idNumber}
						maxLength={64}
						autoComplete="off"
						disabled={busy}
						onChange={event => set("idNumber", event.target.value)}
					/>
					<FieldError message={errors.idNumber} />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="manual-id-issued-on">Date of issue</Label>
					<Input
						id="manual-id-issued-on"
						type="date"
						max={today}
						value={form.dateOfIssue}
						disabled={busy}
						onChange={event => set("dateOfIssue", event.target.value)}
					/>
					<FieldError message={errors.dateOfIssue} />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="manual-id-place">Place of issue / issuing authority</Label>
					<Input
						id="manual-id-place"
						value={form.placeOfIssue}
						maxLength={160}
						disabled={busy}
						onChange={event => set("placeOfIssue", event.target.value)}
					/>
					<FieldError message={errors.placeOfIssue} />
				</div>
			</div>

			<div className="flex flex-col gap-2">
				<Label>Expiry</Label>
				<RadioGroup
					value={form.expiryKind}
					onValueChange={value => set("expiryKind", value === "none" ? "none" : "dated")}
					className="flex flex-wrap gap-4"
					disabled={busy}
				>
					<label className="flex items-center gap-2 text-sm">
						<RadioGroupItem value="dated" />
						Has an expiry date
					</label>
					<label className="flex items-center gap-2 text-sm">
						<RadioGroupItem value="none" />
						No expiry
					</label>
				</RadioGroup>
				{form.expiryKind === "dated" ? (
					<Input
						aria-label="Expiry date"
						type="date"
						min={today}
						className="sm:max-w-56"
						value={form.validUntil}
						disabled={busy}
						onChange={event => set("validUntil", event.target.value)}
					/>
				) : null}
				<FieldError message={errors.validUntil} />
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="manual-id-dob">
						Date of birth <span className="text-muted-foreground font-normal">(optional)</span>
					</Label>
					<Input
						id="manual-id-dob"
						type="date"
						max={today}
						value={form.dateOfBirth}
						disabled={busy}
						onChange={event => set("dateOfBirth", event.target.value)}
					/>
					<FieldError message={errors.dateOfBirth} />
				</div>
			</div>

			<div className="flex flex-col gap-1.5">
				<Label htmlFor="manual-id-notes">
					Notes <span className="text-muted-foreground font-normal">(optional)</span>
				</Label>
				<Textarea
					id="manual-id-notes"
					value={form.notes}
					maxLength={1000}
					rows={2}
					disabled={busy}
					onChange={event => set("notes", event.target.value)}
				/>
			</div>

			<label className="flex items-start gap-2 text-sm">
				<Checkbox
					checked={form.skipLiveness}
					disabled={busy || user.kycBypass === true}
					onCheckedChange={value => set("skipLiveness", value === true)}
					className="mt-0.5"
				/>
				<span>
					Also skip daily and session liveness
					<span className="text-muted-foreground block text-xs">
						{user.kycBypass
							? "Already on for this user."
							: "Turns on the eKYC and liveness bypass for this user."}
					</span>
				</span>
			</label>

			<p className="text-muted-foreground text-xs">
				This marks the user identity-verified and is saved to the audit log under your name. The
				legal name on the profile is not changed.
			</p>
		</div>
	)
}

export function AdminManualIdDialog({
	user,
	open,
	onOpenChange,
}: {
	user: AdminUser
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const isMobile = useIsMobile()
	const summaryQ = useAdminUserManualIdentityQuery(user.id, open)
	const save = useSaveUserManualIdentityMutation()
	const [form, setForm] = React.useState<FormState>(EMPTY_FORM)
	const [front, setFront] = React.useState<ImageSlot>({ kind: "none" })
	const [back, setBack] = React.useState<ImageSlot>({ kind: "none" })
	const [errors, setErrors] = React.useState<FieldErrors>({})
	const [uploading, setUploading] = React.useState(false)
	const prefilledFor = React.useRef<string | null>(null)

	const summary = summaryQ.data
	React.useEffect(() => {
		if (!open) {
			prefilledFor.current = null
			setForm(EMPTY_FORM)
			setFront({ kind: "none" })
			setBack({ kind: "none" })
			setErrors({})
			return
		}
		if (!summary || prefilledFor.current === user.id) return
		prefilledFor.current = user.id
		if (summary.manual) {
			setForm(formFromRecord(summary.manual))
			setFront(storedSlot(summary.manual.front))
			setBack(storedSlot(summary.manual.back))
		}
	}, [open, summary, user.id])

	React.useEffect(() => {
		const urls = [front, back].flatMap(slot => (slot.kind === "picked" ? [slot.previewUrl] : []))
		return () => urls.forEach(url => URL.revokeObjectURL(url))
	}, [front, back])

	const busy = uploading || save.isPending
	const isReplace = Boolean(summary?.manual)

	const submit = async () => {
		const slotId = (slot: ImageSlot, placeholder: string) =>
			slot.kind === "stored" ? slot.fileObjectId : slot.kind === "picked" ? placeholder : ""
		const draft = manualIdInputFromForm({
			userId: user.id,
			form,
			frontFileObjectId: slotId(front, "pending-front"),
			backFileObjectId: slotId(back, "pending-back") || undefined,
		})
		const checked = AdminSaveManualIdentityInputSchema.safeParse(draft)
		if (!checked.success) {
			setErrors(fieldErrorsFromIssues(checked.error.issues))
			return
		}
		setErrors({})
		try {
			setUploading(true)
			const upload = async (slot: ImageSlot) =>
				slot.kind === "picked"
					? (await uploadManualIdImage({ userId: user.id, file: slot.file })).fileObjectId
					: slot.kind === "stored"
						? slot.fileObjectId
						: undefined
			const [frontId, backId] = await Promise.all([upload(front), upload(back)])
			setUploading(false)
			await save.mutateAsync({
				...checked.data,
				frontFileObjectId: frontId ?? "",
				backFileObjectId: backId,
			})
			toast.success(`Manual ID saved. ${user.name} is now identity-verified.`)
			onOpenChange(false)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save the manual ID.")
		} finally {
			setUploading(false)
		}
	}

	const title = isReplace ? "View or replace manual ID" : "Upload manual ID"
	const description =
		"For a government ID HyperVerge does not support. Enter the fields as printed on the ID."
	const body = summaryQ.isPending ? (
		<div className="flex flex-col gap-3">
			<Skeleton className="h-16 w-full" />
			<Skeleton className="h-28 w-full" />
			<Skeleton className="h-40 w-full" />
		</div>
	) : summaryQ.isError ? (
		<p className="text-destructive text-sm">Could not load this user&apos;s ID record.</p>
	) : (
		<ManualIdForm
			user={user}
			summary={summary}
			form={form}
			setForm={setForm}
			front={front}
			back={back}
			setFront={setFront}
			setBack={setBack}
			errors={errors}
			busy={busy}
		/>
	)
	const actions = (
		<>
			<Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
				Cancel
			</Button>
			<Button
				type="button"
				disabled={busy || summaryQ.isPending || summaryQ.isError}
				onClick={() => void submit()}
			>
				{busy ? <Spinner /> : null}
				{uploading ? "Uploading…" : save.isPending ? "Saving…" : "Save and verify identity"}
			</Button>
		</>
	)

	if (isMobile) {
		return (
			<Sheet open={open} onOpenChange={next => !busy && onOpenChange(next)}>
				<SheetContent side="bottom" className="max-h-[92dvh] gap-0 rounded-t-2xl">
					<SheetHeader>
						<SheetTitle>{title}</SheetTitle>
						<SheetDescription>{description}</SheetDescription>
					</SheetHeader>
					<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">{body}</div>
					<SheetFooter className="border-t">{actions}</SheetFooter>
				</SheetContent>
			</Sheet>
		)
	}

	return (
		<Dialog open={open} onOpenChange={next => !busy && onOpenChange(next)}>
			<DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">{body}</div>
				<DialogFooter>{actions}</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
