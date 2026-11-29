"use client"

import * as React from "react"

import { Separator } from "@/core/components/ui/separator"
import {
	Blank,
	CITIZENSHIP_OPTIONS,
	CIVIL_STATUS_OPTIONS,
	DeedDateField,
	DeedEditorLayout,
	MarginSignatures,
	NotarialVenue,
	NotarizationTypeField,
	PageFrame,
	PartyListEditor,
	PRONOUN_OPTIONS,
	SectionHeader,
	SelectField,
	SignatureBlock,
	TextField,
	useDeedDraft,
	WitnessListEditor,
	type PartyFieldSpec,
} from "@/features/legal-templates/components/deed-editor-fields"
import {
	formatPesoAmount,
	pesoAmountFromWords,
	pesoAmountInWords,
	pesoAmountLabel,
	sanitizePesoAmountInput,
	wholeNumberInWords,
} from "@/features/legal-templates/lib/amount-in-words"
import {
	absoluteSaleTerms,
	civilStatusPhrase,
	consentingSpouses,
	marginSigners,
	restoreAbsoluteSaleDraft,
} from "@/features/legal-templates/lib/deed-of-absolute-sale-wording"
import { exportDeedOfAbsoluteSale } from "@/features/legal-templates/lib/deed-pdf-export"
import { partySeparator } from "@/features/legal-templates/lib/motor-vehicle-deed-wording"
import {
	defaultDeedOfAbsoluteSale,
	emptyDeedSaleParty,
	type DeedOfAbsoluteSaleData,
	type DeedSaleParty,
} from "@/features/legal-templates/types"

type DeedVariant = "standard" | "land"

/** The contract-affecting-land variant keeps its own draft and adds marginal signatures. */
const DRAFT_KEYS: Record<DeedVariant, string> = {
	standard: "qlegal:legal-template:deed-of-absolute-sale",
	land: "qlegal:legal-template:deed-of-absolute-sale-land",
}
const FIELD_ID_PREFIX = "das-"

type Data = DeedOfAbsoluteSaleData
type TextFieldKey = {
	[K in keyof Data]: Data[K] extends string ? K : never
}[keyof Data]
type PartyListKey = "sellers" | "buyers"

type FieldSpec = {
	key: TextFieldKey
	label: string
	placeholder?: string
	multiline?: boolean
}

const PARTY_FIELDS: Array<PartyFieldSpec<DeedSaleParty>> = [
	{ key: "name", label: "Full Name", required: true },
	{
		key: "citizenship",
		label: "Citizenship",
		options: CITIZENSHIP_OPTIONS,
		allowOther: true,
		required: true,
	},
	{ key: "civilStatus", label: "Civil Status", options: CIVIL_STATUS_OPTIONS, required: true },
	{
		key: "spouseName",
		label: "Spouse's Full Name",
		visible: party => party.civilStatus === "married",
	},
	{ key: "address", label: "Address", required: true },
]

/** Number fields: digits only, grouped with commas as typed, with words filled in from them. */
const NUMBER_FIELDS: Partial<
	Record<TextFieldKey, { words: TextFieldKey; toWords: (value: string) => string }>
> = {
	priceInFigures: { words: "priceInWords", toWords: pesoAmountInWords },
	areaInFigures: { words: "areaInWords", toWords: wholeNumberInWords },
}

const EXECUTION_FIELDS: FieldSpec[] = [
	{
		key: "executionPlace",
		label: "City/Municipality, Province",
		placeholder: "Mandaue City, Cebu",
	},
	{ key: "executionDate", label: "Date Signed", placeholder: "18th day of August, 2026" },
]

const PROPERTY_FIELDS: FieldSpec[] = [
	{ key: "propertyLocation", label: "Location", placeholder: "Brgy. Tabok, Mandaue City, Cebu" },
	{ key: "tctNo", label: "TCT No.", placeholder: "123-2021004817" },
	{ key: "registryOfDeeds", label: "Registry of Deeds of", placeholder: "Mandaue City" },
	{ key: "areaInFigures", label: "Area in Square Meters", placeholder: "300" },
	{ key: "areaInWords", label: "Area in Words (auto-filled)", placeholder: "THREE HUNDRED" },
	{
		key: "technicalDescription",
		label: "Technical Description",
		placeholder: "A parcel of land (Lot 12, Block 7 …), containing an area of …",
		multiline: true,
	},
]

const CONSIDERATION_FIELDS: FieldSpec[] = [
	{ key: "priceInFigures", label: "Price in Figures (PHP)", placeholder: "4,200,000.00" },
	{
		key: "priceInWords",
		label: "Price in Words (auto-synced with figures)",
		placeholder: "FOUR MILLION TWO HUNDRED THOUSAND PESOS",
	},
]

const fieldId = (key: TextFieldKey) => `${FIELD_ID_PREFIX}${key}`
const partyFieldId = (list: PartyListKey, index: number, key: string) =>
	`${FIELD_ID_PREFIX}${list}-${index}-${key}`
const witnessFieldId = (index: number) => `${FIELD_ID_PREFIX}witness-${index}`

function PartyClauses({ list, parties }: { list: PartyListKey; parties: DeedSaleParty[] }) {
	return (
		<>
			{parties.map((party, index) => (
				<React.Fragment key={index}>
					{partySeparator(index, parties.length)}
					<Blank
						value={party.name.toUpperCase()}
						inputId={partyFieldId(list, index, "name")}
						className="font-bold underline"
					/>
					, of legal age,{" "}
					<Blank value={party.citizenship} inputId={partyFieldId(list, index, "citizenship")} />,{" "}
					<Blank
						value={civilStatusPhrase(party)}
						inputId={partyFieldId(
							list,
							index,
							party.civilStatus === "married" ? "spouseName" : "civilStatus"
						)}
					/>
					, with residence and postal address at{" "}
					<Blank
						value={party.address}
						inputId={partyFieldId(list, index, "address")}
						className="font-bold underline"
					/>
				</React.Fragment>
			))}
		</>
	)
}

function DocumentPreview({ data, marginSignatures }: { data: Data; marginSignatures: boolean }) {
	const terms = absoluteSaleTerms(data)
	const signers = [
		...data.sellers.map((party, index) => ({
			name: party.name,
			inputId: partyFieldId("sellers", index, "name"),
			role: "Seller",
		})),
		...data.buyers.map((party, index) => ({
			name: party.name,
			inputId: partyFieldId("buyers", index, "name"),
			role: "Buyer",
		})),
	]
	const spouses = consentingSpouses(data)

	return (
		<PageFrame
			margin={marginSignatures ? <MarginSignatures signers={marginSigners(data)} /> : undefined}
		>
			<div className="mb-6 text-center text-[12pt] font-bold">DEED OF ABSOLUTE SALE</div>
			<p className="mb-4 font-bold">KNOW ALL MEN BY THESE PRESENTS:</p>

			<p className="mb-3 text-justify indent-12">
				This <strong>DEED OF ABSOLUTE SALE</strong> is made and executed{" "}
				{data.notarizationType === "ren" ? "at " : "in "}
				<NotarialVenue
					type={data.notarizationType}
					place={data.executionPlace}
					typeInputId={fieldId("notarizationType")}
					placeInputId={fieldId("executionPlace")}
					withFacility={false}
				/>
				, by and between:
			</p>
			<p className="mb-3 text-justify indent-12">
				<PartyClauses list="sellers" parties={data.sellers} />, {terms.sellerReferredTo}{" "}
				<strong>&quot;{terms.seller}&quot;</strong>;
			</p>
			<p className="mb-3 text-center">- and -</p>
			<p className="mb-3 text-justify indent-12">
				<PartyClauses list="buyers" parties={data.buyers} />, {terms.buyerReferredTo}{" "}
				<strong>&quot;{terms.buyer}&quot;</strong>.
			</p>

			<p className="mb-3 text-center font-bold">WITNESSETH:</p>
			<p className="mb-3 text-justify indent-12">
				WHEREAS, {terms.registeredOwner} of a certain parcel of land situated in{" "}
				<Blank
					value={data.propertyLocation}
					inputId={fieldId("propertyLocation")}
					className="font-bold underline"
				/>
				, covered by Transfer Certificate of Title (TCT) No.{" "}
				<Blank value={data.tctNo} inputId={fieldId("tctNo")} className="font-bold underline" />,
				issued by the Registry of Deeds of{" "}
				<Blank
					value={data.registryOfDeeds}
					inputId={fieldId("registryOfDeeds")}
					className="font-bold underline"
				/>
				, containing an area of{" "}
				{data.areaInWords.trim() ? (
					<>
						<Blank
							value={data.areaInWords.toUpperCase()}
							inputId={fieldId("areaInWords")}
							className="font-bold underline"
						/>{" "}
						(
					</>
				) : null}
				<Blank
					value={data.areaInFigures}
					inputId={fieldId("areaInFigures")}
					className="font-bold underline"
					fallback="______"
				/>
				{data.areaInWords.trim() ? ")" : null} square meters, more or less, and more particularly
				described as follows:
			</p>
			<blockquote className="mx-6 mb-3 text-justify text-[10pt] whitespace-pre-line">
				&quot;
				<Blank
					value={data.technicalDescription}
					inputId={fieldId("technicalDescription")}
					fallback="Technical description of the property"
				/>
				&quot;
			</blockquote>
			<p className="mb-3 text-justify indent-12">{terms.offer}</p>
			<p className="mb-3 text-justify indent-12">
				NOW, THEREFORE, for and in consideration of the sum of{" "}
				<Blank
					value={data.priceInWords}
					inputId={fieldId("priceInWords")}
					className="font-bold underline"
				/>{" "}
				(
				<Blank
					value={pesoAmountLabel(data.priceInFigures.trim())}
					inputId={fieldId("priceInFigures")}
					fallback="PHP ________"
					className="font-bold underline"
				/>
				), Philippine Currency, receipt of which is hereby acknowledged by the {terms.seller} to{" "}
				{data.sellers.length > 1 ? (
					terms.sellerPronoun
				) : (
					<Blank value={terms.sellerPronoun} inputId={fieldId("sellerPronoun")} />
				)}{" "}
				entire satisfaction, the {terms.seller} {terms.conveys}{" "}
				<strong>SELL, TRANSFER AND CONVEY, IN A MANNER ABSOLUTE AND IRREVOCABLE</strong>, unto the{" "}
				{terms.buyer},{" "}
				{data.buyers.length > 1 ? (
					terms.buyerPronoun
				) : (
					<Blank value={terms.buyerPronoun} inputId={fieldId("buyerPronoun")} />
				)}{" "}
				heirs, successors and assigns, the above-described parcel of land, together with all the
				improvements existing thereon;
			</p>
			<p className="mb-3 text-justify indent-12">{terms.warranty}</p>
			<p className="mb-3 text-justify indent-12">{terms.acceptance}</p>
			<p className="mb-2 text-justify indent-12">
				<strong>IN WITNESS WHEREOF</strong>, the parties have hereunto set their hands this{" "}
				<Blank
					value={data.executionDate}
					inputId={fieldId("executionDate")}
					className="font-bold underline"
				/>
				, at{" "}
				<NotarialVenue
					type={data.notarizationType}
					place={data.executionPlace}
					typeInputId={fieldId("notarizationType")}
					placeInputId={fieldId("executionPlace")}
				/>
				.
			</p>

			<div className="grid grid-cols-2 gap-x-10">
				{signers.map(signer => (
					<SignatureBlock key={signer.inputId} {...signer} />
				))}
			</div>
			{spouses.length > 0 ? (
				<>
					<div className="mt-4 text-[10pt] font-bold">{terms.consentHeading}</div>
					<div className="grid grid-cols-2 gap-x-10">
						{spouses.map(({ party, index }) => (
							<SignatureBlock
								key={index}
								name={party.spouseName}
								inputId={partyFieldId("sellers", index, "spouseName")}
								role="Seller's Spouse"
							/>
						))}
					</div>
				</>
			) : null}
			{data.witnesses.length > 0 ? (
				<>
					<div className="mt-4 text-center text-[10pt] font-bold">SIGNED IN THE PRESENCE OF:</div>
					<div className="grid grid-cols-2 gap-x-10">
						{data.witnesses.map((witness, index) => (
							<SignatureBlock
								key={index}
								name={witness}
								inputId={witnessFieldId(index)}
								role="Witness"
							/>
						))}
					</div>
				</>
			) : null}
		</PageFrame>
	)
}

export function DeedOfAbsoluteSaleEditor({
	onBack,
	variant = "standard",
}: {
	onBack: () => void
	variant?: DeedVariant
}) {
	const { data, update, save, saved } = useDeedDraft(
		DRAFT_KEYS[variant],
		restoreAbsoluteSaleDraft,
		defaultDeedOfAbsoluteSale
	)

	const set = (key: TextFieldKey) => (value: string) => {
		update(prev => {
			if (key === "priceInWords") {
				const figures = pesoAmountFromWords(value)
				return {
					...prev,
					priceInWords: value,
					priceInFigures: figures ?? (value.trim() ? prev.priceInFigures : ""),
				}
			}

			const number = NUMBER_FIELDS[key]
			if (!number) return { ...prev, [key]: value }
			const figures = sanitizePesoAmountInput(value)
			const words = number.toWords(figures)
			// Keep the last good wording while the number is mid-edit; clear it with the figures.
			return {
				...prev,
				[key]: figures,
				[number.words]: words || !figures.trim() ? words : prev[number.words],
			}
		})
	}

	const renderFields = (fields: FieldSpec[]) =>
		fields.map(field =>
			field.key === "executionDate" ? (
				<DeedDateField
					key={field.key}
					id={fieldId(field.key)}
					label={field.label}
					value={data[field.key]}
					onChange={set(field.key)}
				/>
			) : (
				<TextField
					key={field.key}
					id={fieldId(field.key)}
					label={field.label}
					value={data[field.key]}
					onChange={set(field.key)}
					placeholder={field.placeholder}
					multiline={field.multiline}
					inputMode={NUMBER_FIELDS[field.key] ? "decimal" : undefined}
					onBlur={
						field.key === "priceInFigures"
							? value => set("priceInFigures")(formatPesoAmount(value))
							: undefined
					}
				/>
			)
		)

	const renderParties = (list: PartyListKey, role: string, startOpen = true) => (
		<PartyListEditor
			role={role}
			startOpen={startOpen}
			parties={data[list]}
			fields={PARTY_FIELDS}
			fieldId={(index, key) => partyFieldId(list, index, key)}
			onChange={(index, key, value) =>
				update(prev => ({
					...prev,
					[list]: prev[list].map((party, i) => (i === index ? { ...party, [key]: value } : party)),
				}))
			}
			onAdd={() => update(prev => ({ ...prev, [list]: [...prev[list], emptyDeedSaleParty] }))}
			onRemove={index =>
				update(prev => ({ ...prev, [list]: prev[list].filter((_, i) => i !== index) }))
			}
		/>
	)

	return (
		<DeedEditorLayout
			onBack={onBack}
			onSave={save}
			saved={saved}
			title={
				variant === "land"
					? "Deed of Absolute Sale (Contract Affecting Land)"
					: "Deed of Absolute Sale"
			}
			description={
				variant === "land"
					? "Use this template for a contract affecting land, including marginal signatures."
					: "Use this template for the sale and transfer of real property."
			}
			onExport={() => exportDeedOfAbsoluteSale(data, { marginSignatures: variant === "land" })}
			preview={<DocumentPreview data={data} marginSignatures={variant === "land"} />}
			form={
				<>
					<div className="space-y-3">
						<NotarizationTypeField
							id={fieldId("notarizationType")}
							value={data.notarizationType}
							onChange={set("notarizationType")}
						/>
						{/* A remote notarization is executed at the facility, so no place is asked. */}
						{renderFields(
							EXECUTION_FIELDS.filter(
								field => field.key !== "executionPlace" || data.notarizationType === "ien"
							)
						)}
					</div>
					<Separator />
					<div className="flex items-center gap-1.5 text-sm font-semibold">
						Parties to the Agreement
					</div>
					{renderParties("sellers", "Seller")}
					{data.sellers.length === 1 ? (
						<SelectField
							id={fieldId("sellerPronoun")}
							label="Seller Pronoun"
							value={data.sellerPronoun}
							onChange={set("sellerPronoun")}
							options={PRONOUN_OPTIONS}
						/>
					) : null}
					<Separator />
					{renderParties("buyers", "Buyer", false)}
					{data.buyers.length === 1 ? (
						<SelectField
							id={fieldId("buyerPronoun")}
							label="Buyer Pronoun"
							value={data.buyerPronoun}
							onChange={set("buyerPronoun")}
							options={PRONOUN_OPTIONS}
						/>
					) : null}
					<Separator />
					<div className="space-y-3">
						<SectionHeader title="Property" />
						{renderFields(PROPERTY_FIELDS)}
					</div>
					<Separator />
					<div className="space-y-3">
						<SectionHeader title="Consideration" />
						{renderFields(CONSIDERATION_FIELDS)}
					</div>
					<Separator />
					<WitnessListEditor
						witnesses={data.witnesses}
						fieldId={witnessFieldId}
						onChange={(index, value) =>
							update(prev => ({
								...prev,
								witnesses: prev.witnesses.map((witness, i) => (i === index ? value : witness)),
							}))
						}
						onAdd={() => update(prev => ({ ...prev, witnesses: [...prev.witnesses, ""] }))}
						onRemove={index =>
							update(prev => ({
								...prev,
								witnesses: prev.witnesses.filter((_, i) => i !== index),
							}))
						}
					/>
				</>
			}
		/>
	)
}

/** Deed of Absolute Sale (Contract Affecting Land): every party also signs each page's margin. */
export function DeedOfAbsoluteSaleLandEditor({ onBack }: { onBack: () => void }) {
	return <DeedOfAbsoluteSaleEditor onBack={onBack} variant="land" />
}
