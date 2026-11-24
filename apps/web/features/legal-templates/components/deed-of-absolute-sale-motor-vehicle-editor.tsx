"use client"

import * as React from "react"

import { Separator } from "@/core/components/ui/separator"
import {
	Blank,
	CITIZENSHIP_OPTIONS,
	CIVIL_STATUS_OPTIONS,
	DeedDateField,
	DeedEditorLayout,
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
} from "@/features/legal-templates/lib/amount-in-words"
import { exportDeedOfAbsoluteSaleMotorVehicle } from "@/features/legal-templates/lib/deed-pdf-export"
import {
	motorVehicleDeedTerms,
	partySeparator,
	restoreMotorVehicleDeedDraft,
} from "@/features/legal-templates/lib/motor-vehicle-deed-wording"
import {
	defaultDeedOfAbsoluteSaleMotorVehicle,
	emptyDeedParty,
	type DeedOfAbsoluteSaleMotorVehicleData,
	type DeedParty,
} from "@/features/legal-templates/types"

const DRAFT_KEY = "qlegal:legal-template:deed-of-absolute-sale-motor-vehicle"
const FIELD_ID_PREFIX = "dasmv-"

type Data = DeedOfAbsoluteSaleMotorVehicleData
type TextFieldKey = {
	[K in keyof Data]: Data[K] extends string ? K : never
}[keyof Data]
type PartyListKey = "sellers" | "buyers"

type FieldSpec = { key: TextFieldKey; label: string; placeholder?: string }

const PARTY_FIELDS: Array<PartyFieldSpec<DeedParty>> = [
	{ key: "name", label: "Full Name" },
	{ key: "civilStatus", label: "Civil Status", options: CIVIL_STATUS_OPTIONS },
	{ key: "citizenship", label: "Citizenship", options: CITIZENSHIP_OPTIONS, allowOther: true },
	{ key: "address", label: "Residence and Postal Address" },
]

const CONSIDERATION_FIELDS: FieldSpec[] = [
	{ key: "priceInFigures", label: "Price in Figures (PHP)", placeholder: "650,000.00" },
	{
		key: "priceInWords",
		label: "Price in Words (auto-synced with figures)",
		placeholder: "SIX HUNDRED FIFTY THOUSAND PESOS",
	},
]

const VEHICLE_FIELDS: FieldSpec[] = [
	{ key: "vehicleMake", label: "Make", placeholder: "Toyota" },
	{ key: "vehicleModel", label: "Model/Series", placeholder: "Vios 1.3 XLE CVT" },
	{ key: "vehicleYearModel", label: "Year Model", placeholder: "2021" },
	{ key: "vehicleBodyType", label: "Body Type", placeholder: "Sedan" },
	{ key: "vehicleColor", label: "Color", placeholder: "Silver Metallic" },
	{ key: "vehicleChassisNo", label: "Chassis/Serial No." },
	{ key: "vehicleEngineNo", label: "Engine/Motor No." },
	{ key: "vehiclePlateNo", label: "Plate No." },
	{ key: "vehicleMvFileNo", label: "MV File No." },
	{ key: "vehicleCrNo", label: "CR No." },
]

const EXECUTION_FIELDS: FieldSpec[] = [
	{ key: "executionDate", label: "Date Signed", placeholder: "18th day of August, 2026" },
	{ key: "executionPlace", label: "Place Signed", placeholder: "Mandaue City, Cebu" },
]

const fieldId = (key: TextFieldKey) => `${FIELD_ID_PREFIX}${key}`
const partyFieldId = (list: PartyListKey, index: number, key: string) =>
	`${FIELD_ID_PREFIX}${list}-${index}-${key}`
const witnessFieldId = (index: number) => `${FIELD_ID_PREFIX}witness-${index}`

function PartyClauses({ list, parties }: { list: PartyListKey; parties: DeedParty[] }) {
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
					<Blank value={party.civilStatus} inputId={partyFieldId(list, index, "civilStatus")} />,{" "}
					<Blank value={party.citizenship} inputId={partyFieldId(list, index, "citizenship")} />,
					with residence and postal address at{" "}
					<Blank value={party.address} inputId={partyFieldId(list, index, "address")} />
				</React.Fragment>
			))}
		</>
	)
}

function DocumentPreview({ data }: { data: Data }) {
	const terms = motorVehicleDeedTerms(data)
	const vehicleRows: Array<[string, TextFieldKey, string, TextFieldKey]> = [
		["Make", "vehicleMake", "Chassis/Serial No.", "vehicleChassisNo"],
		["Model/Series", "vehicleModel", "Engine/Motor No.", "vehicleEngineNo"],
		["Year Model", "vehicleYearModel", "Plate No.", "vehiclePlateNo"],
		["Body Type", "vehicleBodyType", "MV File No.", "vehicleMvFileNo"],
		["Color", "vehicleColor", "CR No.", "vehicleCrNo"],
	]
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

	return (
		<PageFrame>
			<div className="mb-6 text-center text-[12pt] font-bold">
				DEED OF ABSOLUTE SALE OF MOTOR VEHICLE
			</div>
			<p className="mb-4 font-bold">KNOW ALL MEN BY THESE PRESENTS:</p>

			<p className="mb-3 text-justify indent-12">
				That {terms.sellerSubject}, <PartyClauses list="sellers" parties={data.sellers} />,{" "}
				{terms.sellerReferredTo} <strong>&quot;{terms.seller}&quot;</strong>, for and in
				consideration of the sum of{" "}
				<Blank value={data.priceInWords} inputId={fieldId("priceInWords")} /> (
				<Blank
					value={pesoAmountLabel(data.priceInFigures.trim())}
					inputId={fieldId("priceInFigures")}
					fallback="PHP ________"
				/>
				), Philippine Currency, receipt of which in full is hereby acknowledged from{" "}
				<PartyClauses list="buyers" parties={data.buyers} />, {terms.buyerReferredTo}{" "}
				<strong>&quot;{terms.buyer}&quot;</strong>, do hereby{" "}
				<strong>SELL, TRANSFER AND CONVEY</strong>, in a manner absolute and irrevocable, unto the
				said {terms.buyer},{" "}
				{data.buyers.length > 1 ? (
					terms.heirsPronoun
				) : (
					<Blank value={terms.heirsPronoun} inputId={fieldId("buyerPronoun")} />
				)}{" "}
				heirs and assigns, the following motor vehicle, more particularly described as follows:
			</p>

			<table className="mx-auto my-4 w-[85%] border-collapse text-[10pt]">
				<tbody>
					{vehicleRows.map(([leftLabel, leftKey, rightLabel, rightKey]) => (
						<tr key={leftKey}>
							<td className="w-1/2 border border-black px-1.5 py-0.5">
								<strong>{leftLabel}:</strong>{" "}
								<Blank value={data[leftKey]} inputId={fieldId(leftKey)} fallback="______" />
							</td>
							<td className="w-1/2 border border-black px-1.5 py-0.5">
								<strong>{rightLabel}:</strong>{" "}
								<Blank value={data[rightKey]} inputId={fieldId(rightKey)} fallback="______" />
							</td>
						</tr>
					))}
				</tbody>
			</table>

			<p className="mb-3 text-justify indent-12">{terms.warranty}</p>
			<p className="mb-3 text-justify indent-12">{terms.registration}</p>
			<p className="mb-2 text-justify indent-12">
				<strong>IN WITNESS WHEREOF</strong>, we have hereunto set our hands this{" "}
				<Blank value={data.executionDate} inputId={fieldId("executionDate")} />, at{" "}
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

export function DeedOfAbsoluteSaleMotorVehicleEditor({ onBack }: { onBack: () => void }) {
	const { data, update, save, saved } = useDeedDraft(
		DRAFT_KEY,
		restoreMotorVehicleDeedDraft,
		defaultDeedOfAbsoluteSaleMotorVehicle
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
			if (key !== "priceInFigures") return { ...prev, [key]: value }
			const figures = sanitizePesoAmountInput(value)
			const words = pesoAmountInWords(figures)
			// Keep the last good wording while the amount is mid-edit; clear it with the figures.
			const priceInWords = words || !figures.trim() ? words : prev.priceInWords
			return { ...prev, priceInFigures: figures, priceInWords }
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
					inputMode={field.key === "priceInFigures" ? "decimal" : undefined}
					onBlur={
						field.key === "priceInFigures"
							? value => set("priceInFigures")(formatPesoAmount(value))
							: undefined
					}
				/>
			)
		)

	const renderParties = (list: PartyListKey, role: string) => (
		<PartyListEditor
			role={role}
			parties={data[list]}
			fields={PARTY_FIELDS}
			fieldId={(index, key) => partyFieldId(list, index, key)}
			onChange={(index, key, value) =>
				update(prev => ({
					...prev,
					[list]: prev[list].map((party, i) => (i === index ? { ...party, [key]: value } : party)),
				}))
			}
			onAdd={() => update(prev => ({ ...prev, [list]: [...prev[list], emptyDeedParty] }))}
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
			title="Deed of Absolute Sale of Motor Vehicle"
			description="Use this template for the sale and transfer of a motor vehicle."
			onExport={() => exportDeedOfAbsoluteSaleMotorVehicle(data)}
			preview={<DocumentPreview data={data} />}
			form={
				<>
					{renderParties("sellers", "Seller")}
					<Separator />
					{renderParties("buyers", "Buyer")}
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
						<SectionHeader title="Consideration" />
						{renderFields(CONSIDERATION_FIELDS)}
					</div>
					<Separator />
					<div className="space-y-3">
						<SectionHeader title="Motor Vehicle" />
						{renderFields(VEHICLE_FIELDS)}
					</div>
					<Separator />
					<div className="space-y-3">
						<SectionHeader title="Execution" />
						<NotarizationTypeField
							id={fieldId("notarizationType")}
							value={data.notarizationType}
							onChange={set("notarizationType")}
						/>
						{/* A remote notarization is signed at the facility, so no place is asked. */}
						{renderFields(
							EXECUTION_FIELDS.filter(
								field => field.key !== "executionPlace" || data.notarizationType === "ien"
							)
						)}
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
