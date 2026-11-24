"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	LEGAL_EXPERTISE_FIELDS,
	LEGAL_EXPERTISE_OTHER_LABELS,
	STAFF_OFW_PHONE_MESSAGING_LABELS,
	STAFF_OFW_PHONE_MESSAGING_OPTIONS,
	mapStaffOfwPracticeArea,
	staffOfwConsultationEnpQredits,
	type CreateStaffOfwConsultationInput,
	type StaffOfwPhoneMessaging,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	useCreateStaffOfwConsultationMutation,
	useStaffConsultationClientsQuery,
	useStaffConsultationOpenSlotsQuery,
	useStaffConsultationProfessionalsQuery,
} from "@/features/staff-consultation-booking/api/staff-consultations.hooks"
import {
	STAFF_OFW_COUNTRIES,
	STAFF_OFW_DIAL_CODES,
} from "@/features/staff-consultation-booking/lib/staff-ofw-countries"

const REGISTRATION_URL = "https://consultation-booking.quanbyit.com/book-consultation/register"

type PickedUser = {
	userId: string
	name: string
	email: string | null
}

function formatSlot(iso: string, timeZone: string) {
	const date = new Date(iso)
	return new Intl.DateTimeFormat("en-PH", {
		timeZone,
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

function SearchPicker(props: {
	label: string
	placeholder: string
	value: string
	onValueChange: (v: string) => void
	selected: PickedUser | null
	onClear: () => void
	options: PickedUser[]
	loading: boolean
	onPick: (u: PickedUser) => void
	badge?: (u: PickedUser) => string | null
}) {
	return (
		<div className="space-y-2">
			<Label>{props.label}</Label>
			{props.selected ? (
				<div className="border-border flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
					<div className="min-w-0">
						<p className="truncate text-sm font-medium">{props.selected.name}</p>
						{props.selected.email ? (
							<p className="text-muted-foreground truncate text-xs">{props.selected.email}</p>
						) : null}
					</div>
					<Button type="button" variant="ghost" size="sm" onClick={props.onClear}>
						Change
					</Button>
				</div>
			) : (
				<>
					<Input
						value={props.value}
						onChange={e => props.onValueChange(e.target.value)}
						placeholder={props.placeholder}
						autoComplete="off"
					/>
					{props.value.trim().length >= 2 ? (
						<div className="border-border max-h-48 overflow-y-auto rounded-lg border">
							{props.loading ? (
								<p className="text-muted-foreground p-3 text-sm">Searching…</p>
							) : props.options.length === 0 ? (
								<p className="text-muted-foreground p-3 text-sm">No matches</p>
							) : (
								<ul>
									{props.options.map(opt => (
										<li key={opt.userId}>
											<button
												type="button"
												className="hover:bg-muted/60 flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
												onClick={() => props.onPick(opt)}
											>
												<span className="min-w-0">
													<span className="block truncate font-medium">{opt.name}</span>
													{opt.email ? (
														<span className="text-muted-foreground block truncate text-xs">
															{opt.email}
														</span>
													) : null}
												</span>
												{props.badge?.(opt) ? (
													<span className="text-muted-foreground shrink-0 text-xs">
														{props.badge(opt)}
													</span>
												) : null}
											</button>
										</li>
									))}
								</ul>
							)}
						</div>
					) : null}
				</>
			)}
		</div>
	)
}

function MessagingRadios(props: {
	legend: string
	name: string
	value: StaffOfwPhoneMessaging | ""
	onChange: (value: StaffOfwPhoneMessaging) => void
	required?: boolean
}) {
	return (
		<fieldset className="space-y-2">
			<legend className="text-sm font-medium">
				{props.legend}
				{props.required ? " *" : null}
			</legend>
			<div className="flex flex-wrap gap-3">
				{STAFF_OFW_PHONE_MESSAGING_OPTIONS.map(option => (
					<label key={option} className="flex items-center gap-2 text-sm">
						<input
							type="radio"
							name={props.name}
							value={option}
							checked={props.value === option}
							onChange={() => props.onChange(option)}
							className="accent-primary"
						/>
						{STAFF_OFW_PHONE_MESSAGING_LABELS[option]}
					</label>
				))}
			</div>
		</fieldset>
	)
}

const PRESET_FIELDS = LEGAL_EXPERTISE_FIELDS as readonly string[]

function PracticeAreaPicker(props: {
	value: string[]
	onChange: (value: string[]) => void
}) {
	const selectedPresets = new Set(props.value.filter(v => PRESET_FIELDS.includes(v)))
	const [otherText, setOtherText] = React.useState(
		() => props.value.find(v => !PRESET_FIELDS.includes(v)) ?? ""
	)

	function emit(nextSelected: Set<string>, nextOtherRaw: string) {
		const presets = PRESET_FIELDS.filter(field => nextSelected.has(field))
		const mappedOther = mapStaffOfwPracticeArea(nextOtherRaw)
		if (!mappedOther) {
			props.onChange(presets)
			return
		}
		if (PRESET_FIELDS.includes(mappedOther)) {
			const withMapped = presets.includes(mappedOther) ? presets : [...presets, mappedOther]
			props.onChange(withMapped)
			return
		}
		props.onChange([...presets, mappedOther])
	}

	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<Label>Area of practice *</Label>
				<p className="text-muted-foreground text-sm">
					Search and pick one or more areas. Not listed? Pick Other and describe it.
				</p>
			</div>
			<div className="grid gap-2 sm:grid-cols-2">
				{LEGAL_EXPERTISE_FIELDS.map(field => {
					const id = `staff-ofw-practice-${field.toLowerCase().replace(/[^a-z]+/g, "-")}`
					return (
						<div key={field} className="flex items-start gap-2.5">
							<Checkbox
								id={id}
								className="mt-0.5"
								checked={selectedPresets.has(field)}
								onCheckedChange={checked => {
									const next = new Set(selectedPresets)
									if (checked === true) next.add(field)
									else next.delete(field)
									emit(next, otherText)
								}}
							/>
							<Label htmlFor={id} className="cursor-pointer text-sm leading-5 font-normal">
								{field}
							</Label>
						</div>
					)
				})}
			</div>
			<div className="space-y-1.5">
				<Label htmlFor="staff-ofw-other-practice">{LEGAL_EXPERTISE_OTHER_LABELS.expertise}</Label>
				<Input
					id="staff-ofw-other-practice"
					value={otherText}
					maxLength={120}
					placeholder="e.g. Administrative Law, Banking"
					onChange={e => {
						setOtherText(e.target.value)
						emit(selectedPresets, e.target.value)
					}}
				/>
			</div>
		</section>
	)
}

export function StaffOfwConsultationScheduler() {
	const [clientSearch, setClientSearch] = React.useState("")
	const [proSearch, setProSearch] = React.useState("")
	const [client, setClient] = React.useState<PickedUser | null>(null)
	const [pro, setPro] = React.useState<(PickedUser & { isEnp?: boolean }) | null>(null)
	const [scheduledAt, setScheduledAt] = React.useState<string | null>(null)

	const [countryOfResidence, setCountryOfResidence] = React.useState("")
	const [preferredTimesNote, setPreferredTimesNote] = React.useState("")
	const [areasOfPractice, setAreasOfPractice] = React.useState<string[]>([])
	const [legalConcern, setLegalConcern] = React.useState("")
	const [phone1CountryCode, setPhone1CountryCode] = React.useState("+971")
	const [phone1, setPhone1] = React.useState("")
	const [phone1Messaging, setPhone1Messaging] = React.useState<StaffOfwPhoneMessaging | "">("")
	const [phone2CountryCode, setPhone2CountryCode] = React.useState("+971")
	const [phone2, setPhone2] = React.useState("")
	const [phone2Messaging, setPhone2Messaging] = React.useState<StaffOfwPhoneMessaging | "">("")
	const [jobTitle, setJobTitle] = React.useState("")
	const [company, setCompany] = React.useState("")

	const clientsQ = useStaffConsultationClientsQuery(clientSearch)
	const prosQ = useStaffConsultationProfessionalsQuery(proSearch)
	const slotsQ = useStaffConsultationOpenSlotsQuery(pro?.userId ?? null)
	const createM = useCreateStaffOfwConsultationMutation()

	const enpQredits = staffOfwConsultationEnpQredits(30)
	const timeZone = slotsQ.data?.timeZone ?? "Asia/Manila"
	const slots = slotsQ.data?.slots ?? []

	const intakeReady =
		Boolean(countryOfResidence.trim()) &&
		areasOfPractice.length > 0 &&
		Boolean(legalConcern.trim()) &&
		Boolean(phone1.trim()) &&
		Boolean(phone1CountryCode.trim()) &&
		Boolean(phone1Messaging) &&
		(!phone2.trim() || Boolean(phone2Messaging))

	const canSubmit = Boolean(client && pro && scheduledAt && intakeReady && !createM.isPending)

	function resetForm() {
		setClient(null)
		setPro(null)
		setScheduledAt(null)
		setClientSearch("")
		setProSearch("")
		setCountryOfResidence("")
		setPreferredTimesNote("")
		setAreasOfPractice([])
		setLegalConcern("")
		setPhone1CountryCode("+971")
		setPhone1("")
		setPhone1Messaging("")
		setPhone2CountryCode("+971")
		setPhone2("")
		setPhone2Messaging("")
		setJobTitle("")
		setCompany("")
	}

	async function onConfirm() {
		if (!client || !pro || !scheduledAt || !phone1Messaging) return
		const payload: CreateStaffOfwConsultationInput = {
			clientUserId: client.userId,
			enpUserId: pro.userId,
			scheduledAt,
			countryOfResidence: countryOfResidence.trim(),
			areasOfPractice,
			legalConcern: legalConcern.trim(),
			phone1CountryCode: phone1CountryCode.trim(),
			phone1: phone1.trim(),
			phone1Messaging,
			phone2: phone2.trim() || undefined,
			phone2CountryCode: phone2.trim() ? phone2CountryCode.trim() : undefined,
			phone2Messaging: phone2.trim() && phone2Messaging ? phone2Messaging : undefined,
			jobTitle: jobTitle.trim() || undefined,
			company: company.trim() || undefined,
			registrationPreferredTimesNote: preferredTimesNote.trim() || undefined,
		}
		try {
			const result = await createM.mutateAsync(payload)
			toast.success(
				`Booked OFW consultation (${result.enpQredits} Qredits for ENP, client fee waived).`
			)
			resetForm()
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not create consultation")
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>OFW / International consultation</CardTitle>
				<CardDescription>
					Transcribe from the{" "}
					<a
						href={REGISTRATION_URL}
						target="_blank"
						rel="noreferrer"
						className="text-primary underline-offset-4 hover:underline"
					>
						consultation-booking registration
					</a>
					. Look up the client by registration email, pick the confirmed ENP slot, and enter the
					same Details fields. Client fee is waived; ENP is charged {enpQredits} Qredits (50% of
					the overseas rate).
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-8">
				<section className="space-y-4">
					<div>
						<h3 className="text-sm font-semibold tracking-tight">Participants</h3>
						<p className="text-muted-foreground text-sm">
							Full name and email come from the existing client account (match the registration).
						</p>
					</div>
					<div className="grid gap-6 md:grid-cols-2">
						<SearchPicker
							label="Full name / Email (client)"
							placeholder="Search client name or email"
							value={clientSearch}
							onValueChange={setClientSearch}
							selected={client}
							onClear={() => {
								setClient(null)
								setClientSearch("")
							}}
							options={clientsQ.data ?? []}
							loading={clientsQ.isFetching}
							onPick={u => {
								setClient(u)
								setClientSearch("")
							}}
						/>
						<SearchPicker
							label="ENP / Lawyer"
							placeholder="Search professional name or email"
							value={proSearch}
							onValueChange={v => {
								setProSearch(v)
								setScheduledAt(null)
							}}
							selected={pro}
							onClear={() => {
								setPro(null)
								setProSearch("")
								setScheduledAt(null)
							}}
							options={(prosQ.data ?? []).map(p => ({
								userId: p.userId,
								name: p.name,
								email: p.email,
							}))}
							loading={prosQ.isFetching}
							onPick={u => {
								const full = (prosQ.data ?? []).find(p => p.userId === u.userId)
								setPro({ ...u, isEnp: full?.isEnp })
								setProSearch("")
								setScheduledAt(null)
							}}
							badge={u => {
								const full = (prosQ.data ?? []).find(p => p.userId === u.userId)
								return full ? (full.isEnp ? "ENP" : "Lawyer") : null
							}}
						/>
					</div>
				</section>

				<section className="space-y-4">
					<div>
						<h3 className="text-sm font-semibold tracking-tight">Schedule</h3>
						<p className="text-muted-foreground text-sm">
							Country of residence and the confirmed preferred time (coordinator-confirmed slot).
						</p>
					</div>
					<div className="grid gap-4 md:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="staff-ofw-country">Country of residence *</Label>
							<select
								id="staff-ofw-country"
								className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
								value={countryOfResidence}
								onChange={e => {
									const next = e.target.value
									setCountryOfResidence(next)
									const match = STAFF_OFW_COUNTRIES.find(c => c.name === next)
									if (match && match.dialCode !== "+") {
										setPhone1CountryCode(match.dialCode)
										if (!phone2.trim()) setPhone2CountryCode(match.dialCode)
									}
								}}
							>
								<option value="">Select your country</option>
								{STAFF_OFW_COUNTRIES.map(c => (
									<option key={c.name} value={c.name}>
										{c.name}
									</option>
								))}
							</select>
						</div>
						<div className="space-y-2 md:col-span-2">
							<Label htmlFor="staff-ofw-preferred-note">
								Registration preferred times (optional)
							</Label>
							<Textarea
								id="staff-ofw-preferred-note"
								value={preferredTimesNote}
								onChange={e => setPreferredTimesNote(e.target.value)}
								maxLength={1000}
								placeholder="Paste preferred date/time 2–3 or coordinator notes from the registration"
								rows={2}
							/>
						</div>
					</div>

					<div className="space-y-3">
						<Label>Confirmed 30-minute slot *</Label>
						{!pro ? (
							<p className="text-muted-foreground text-sm">
								Select a professional to load open slots.
							</p>
						) : slotsQ.isLoading ? (
							<p className="text-muted-foreground text-sm">Loading open slots…</p>
						) : slots.length === 0 ? (
							<p className="text-muted-foreground text-sm">
								No open consultation slots in the next two weeks.
							</p>
						) : (
							<div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
								{slots.map(iso => {
									const selected = scheduledAt === iso
									return (
										<button
											key={iso}
											type="button"
											onClick={() => setScheduledAt(iso)}
											className={cn(
												"border-border rounded-lg border px-3 py-2 text-left text-sm transition-colors",
												selected
													? "border-primary bg-primary/10 text-primary"
													: "hover:bg-muted/60"
											)}
										>
											{formatSlot(iso, timeZone)}
										</button>
									)
								})}
							</div>
						)}
					</div>
				</section>

				<section className="space-y-4">
					<div>
						<h3 className="text-sm font-semibold tracking-tight">Details</h3>
						<p className="text-muted-foreground text-sm">
							Same fields as the consultation-booking registration Details step.
						</p>
					</div>

					<PracticeAreaPicker value={areasOfPractice} onChange={setAreasOfPractice} />

					<div className="space-y-2">
						<Label htmlFor="staff-ofw-legal-concern">Tell Us About Your Legal Concern *</Label>
						<p className="text-muted-foreground text-sm">
							Briefly describe your situation so the ENP can prepare. Plain text only.
						</p>
						<Textarea
							id="staff-ofw-legal-concern"
							value={legalConcern}
							onChange={e => setLegalConcern(e.target.value)}
							maxLength={2000}
							rows={4}
							placeholder="e.g. My employer has not paid my final salary and I need advice on my options."
							required
						/>
						<p className="text-muted-foreground text-xs">{legalConcern.length} / 2,000 characters</p>
					</div>

					<div className="space-y-4 rounded-lg border p-4">
						<p className="text-sm font-medium">Phone 1 *</p>
						<p className="text-muted-foreground text-sm">
							Our coordinator may contact you on this number about your consultation.
						</p>
						<div className="grid gap-3 sm:grid-cols-[140px_1fr]">
							<div className="space-y-2">
								<Label htmlFor="staff-ofw-phone1-code">Country code</Label>
								<select
									id="staff-ofw-phone1-code"
									className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
									value={phone1CountryCode}
									onChange={e => setPhone1CountryCode(e.target.value)}
								>
									{STAFF_OFW_DIAL_CODES.map(code => (
										<option key={`p1-${code}`} value={code}>
											{code}
										</option>
									))}
								</select>
							</div>
							<div className="space-y-2">
								<Label htmlFor="staff-ofw-phone1">Phone 1 *</Label>
								<Input
									id="staff-ofw-phone1"
									type="tel"
									value={phone1}
									onChange={e => setPhone1(e.target.value)}
									placeholder="917 123 4567"
									autoComplete="tel"
								/>
							</div>
						</div>
						<MessagingRadios
							legend="Is Phone 1 on WhatsApp, Viber, both, or neither?"
							name="phone1-messaging"
							value={phone1Messaging}
							onChange={setPhone1Messaging}
							required
						/>
					</div>

					<div className="space-y-4 rounded-lg border p-4">
						<p className="text-sm font-medium">Phone 2 (optional)</p>
						<div className="grid gap-3 sm:grid-cols-[140px_1fr]">
							<div className="space-y-2">
								<Label htmlFor="staff-ofw-phone2-code">Country code</Label>
								<select
									id="staff-ofw-phone2-code"
									className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
									value={phone2CountryCode}
									onChange={e => setPhone2CountryCode(e.target.value)}
								>
									{STAFF_OFW_DIAL_CODES.map(code => (
										<option key={`p2-${code}`} value={code}>
											{code}
										</option>
									))}
								</select>
							</div>
							<div className="space-y-2">
								<Label htmlFor="staff-ofw-phone2">Phone 2 (optional)</Label>
								<Input
									id="staff-ofw-phone2"
									type="tel"
									value={phone2}
									onChange={e => setPhone2(e.target.value)}
									placeholder="917 123 4567"
									autoComplete="tel"
								/>
							</div>
						</div>
						<MessagingRadios
							legend="Is Phone 2 on WhatsApp, Viber, both, or neither?"
							name="phone2-messaging"
							value={phone2Messaging}
							onChange={setPhone2Messaging}
						/>
					</div>

					<div className="grid gap-4 md:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="staff-ofw-job">Job title (optional)</Label>
							<Input
								id="staff-ofw-job"
								value={jobTitle}
								onChange={e => setJobTitle(e.target.value)}
								maxLength={120}
								placeholder="e.g. Accountant, Nurse, Business Owner"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="staff-ofw-company">Company (optional)</Label>
							<Input
								id="staff-ofw-company"
								value={company}
								onChange={e => setCompany(e.target.value)}
								maxLength={200}
								placeholder="Your company name"
							/>
						</div>
					</div>
				</section>

				<div className="bg-muted/40 space-y-2 rounded-lg p-4 text-sm">
					<p className="font-medium">Confirm</p>
					<p>
						<span className="font-medium">Client:</span>{" "}
						{client ? `${client.name}${client.email ? ` · ${client.email}` : ""}` : "—"}
					</p>
					<p>
						<span className="font-medium">Professional:</span>{" "}
						{pro ? `${pro.name}${pro.isEnp === false ? " (Lawyer)" : " (ENP)"}` : "—"}
					</p>
					<p>
						<span className="font-medium">Country of residence:</span>{" "}
						{countryOfResidence || "—"}
					</p>
					<p>
						<span className="font-medium">Confirmed slot:</span>{" "}
						{scheduledAt ? formatSlot(scheduledAt, timeZone) : "—"}
					</p>
					<p>
						<span className="font-medium">Areas of practice:</span>{" "}
						{areasOfPractice.length > 0 ? areasOfPractice.join(", ") : "—"}
					</p>
					<p>
						<span className="font-medium">Legal concern:</span>{" "}
						{legalConcern.trim() || "—"}
					</p>
					<p>
						<span className="font-medium">Phone 1:</span>{" "}
						{phone1.trim()
							? `${phone1CountryCode} ${phone1.trim()}${
									phone1Messaging
										? ` (${STAFF_OFW_PHONE_MESSAGING_LABELS[phone1Messaging]})`
										: ""
								}`
							: "—"}
					</p>
					{phone2.trim() ? (
						<p>
							<span className="font-medium">Phone 2:</span> {phone2CountryCode} {phone2.trim()}
							{phone2Messaging
								? ` (${STAFF_OFW_PHONE_MESSAGING_LABELS[phone2Messaging]})`
								: ""}
						</p>
					) : null}
					{jobTitle.trim() ? (
						<p>
							<span className="font-medium">Job title:</span> {jobTitle.trim()}
						</p>
					) : null}
					{company.trim() ? (
						<p>
							<span className="font-medium">Company:</span> {company.trim()}
						</p>
					) : null}
					<p>
						<span className="font-medium">Duration:</span> 30 minutes (remote)
					</p>
					<p>
						<span className="font-medium">Client fee:</span> Waived (₱0)
					</p>
					<p>
						<span className="font-medium">ENP Qredits:</span> {enpQredits} (overseas × 50%)
					</p>
				</div>

				<div className="flex justify-end">
					<Button type="button" disabled={!canSubmit} onClick={() => void onConfirm()}>
						{createM.isPending ? "Booking…" : "Confirm booking"}
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
