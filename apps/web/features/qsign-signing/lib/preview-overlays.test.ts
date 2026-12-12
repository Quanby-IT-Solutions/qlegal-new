import { describe, expect, it } from "vitest"

import type { DocumentField, Recipient, SigningUiField } from "@repo/signing-ui"

import {
	placementPreviewLegend,
	placementPreviewOverlays,
	PLOT_PREVIEW_SAMPLE_INITIALS,
	PLOT_PREVIEW_SAMPLE_SIGNATURE,
	plotPreviewSampleForType,
	signedAppearanceOverlays,
} from "./preview-overlays"

const recipients: Recipient[] = [
	{
		id: "client-1",
		email: "client@example.com",
		name: "Alamil Client",
		role: "SIGNER",
		color: "#3B82F6",
		isNotary: false,
	},
	{
		id: "enp-1",
		email: "enp@example.com",
		name: "Alamil ENP",
		role: "SIGNER",
		color: "#EF4444",
		isNotary: true,
	},
	{
		id: "unused-1",
		email: "unused@example.com",
		name: "No Fields",
		role: "SIGNER",
		color: "#10B981",
		isNotary: false,
	},
]

function documentField(overrides: Partial<DocumentField>): DocumentField {
	return {
		id: "f1",
		type: "SIGNATURE",
		label: "Signature",
		required: true,
		options: [],
		position: { x: 10, y: 20, pageNumber: 1 },
		size: { width: 120, height: 40 },
		rotation: 0,
		recipientId: "client-1",
		...overrides,
	} as DocumentField
}

function uiField(overrides: Partial<SigningUiField>): SigningUiField {
	return {
		id: "s1",
		type: "SIGNATURE",
		label: "Alamil Client — Signature",
		pageNumber: 1,
		x: 10,
		y: 20,
		width: 120,
		height: 40,
		signed: false,
		rotation: 0,
		...overrides,
	} as SigningUiField
}

describe("placementPreviewOverlays", () => {
	it("draws every plotted field read-only, in its signer's colour and page position", () => {
		const overlays = placementPreviewOverlays(
			[
				documentField({ id: "a" }),
				documentField({
					id: "b",
					recipientId: "enp-1",
					position: { x: 300, y: 500, pageNumber: 2 },
					rotation: 90,
				}),
			],
			recipients
		)

		expect(overlays).toHaveLength(2)
		expect(overlays[0]).toMatchObject({
			id: "a",
			type: "SIGNATURE",
			position: { x: 10, y: 20, pageNumber: 1 },
			size: { width: 120, height: 40 },
			color: "#3B82F6",
			signed: false,
			interactive: false,
		})
		expect(overlays[0]?.label).toContain("Alamil Client")
		// Both the client's and the ENP's signature fields get the same sample mark.
		expect(overlays[0]?.previewValue).toBe(PLOT_PREVIEW_SAMPLE_SIGNATURE)
		expect(overlays[1]).toMatchObject({
			position: { x: 300, y: 500, pageNumber: 2 },
			color: "#EF4444",
			rotation: 90,
			interactive: false,
			previewValue: PLOT_PREVIEW_SAMPLE_SIGNATURE,
			signed: false,
		})
	})

	it("puts a sample mark in every signature and initials field, including the certificate slot, but not in name or date fields", () => {
		const overlays = placementPreviewOverlays(
			[
				documentField({ id: "sig", type: "SIGNATURE" }),
				documentField({ id: "ini", type: "INITIAL", recipientId: "enp-1" }),
				documentField({
					id: "cert",
					type: "SIGNATURE",
					recipientId: "enp-1",
					purpose: "notary_certificate_signature",
				}),
				documentField({ id: "name", type: "NAME" }),
				documentField({ id: "date", type: "DATE", recipientId: "enp-1" }),
			],
			recipients
		)
		expect(overlays.find(field => field.id === "sig")?.previewValue).toBe(
			PLOT_PREVIEW_SAMPLE_SIGNATURE
		)
		expect(overlays.find(field => field.id === "ini")?.previewValue).toBe(
			PLOT_PREVIEW_SAMPLE_INITIALS
		)
		expect(overlays.find(field => field.id === "cert")?.previewValue).toBe(
			PLOT_PREVIEW_SAMPLE_SIGNATURE
		)
		expect(overlays.find(field => field.id === "name")?.previewValue).toBeUndefined()
		expect(overlays.find(field => field.id === "date")?.previewValue).toBeUndefined()
	})

	it("the sample is a wide handwritten-looking SVG, never saved as a real signature", () => {
		expect(PLOT_PREVIEW_SAMPLE_SIGNATURE.startsWith("data:image/svg+xml")).toBe(true)
		expect(plotPreviewSampleForType("SIGNATURE")).toBe(PLOT_PREVIEW_SAMPLE_SIGNATURE)
		expect(plotPreviewSampleForType("NAME")).toBeUndefined()
	})

	it("labels the locked notary certificate slot as the certificate", () => {
		const [overlay] = placementPreviewOverlays(
			[
				documentField({
					id: "cert",
					recipientId: "enp-1",
					purpose: "notary_certificate_signature",
				}),
			],
			recipients
		)
		expect(overlay?.label).toContain("Certificate")
	})
})

describe("placementPreviewLegend", () => {
	it("lists only the signers who have a field, marking the ENP", () => {
		expect(
			placementPreviewLegend(
				[documentField({ id: "a" }), documentField({ id: "b", recipientId: "enp-1" })],
				recipients
			)
		).toEqual([
			{ label: "Alamil Client", color: "#3B82F6" },
			{ label: "Alamil ENP (ENP)", color: "#EF4444" },
		])
	})
})

describe("signedAppearanceOverlays", () => {
	it("draws signed ink without a box and never as a tap target", () => {
		const [overlay] = signedAppearanceOverlays(
			[uiField({ signed: true, signatureValue: "data:image/png;base64,QQ==" })],
			[]
		)
		expect(overlay).toMatchObject({
			signed: true,
			signatureValue: "data:image/png;base64,QQ==",
			inkOnly: true,
			interactive: false,
			muted: false,
		})
	})

	it("keeps a field with no ink to show as a gray placeholder", () => {
		const overlays = signedAppearanceOverlays(
			[uiField({ id: "own-open" })],
			[
				uiField({ id: "peer-open", label: "Notary certificate" }),
				// Signed, but the server has not shared that party's ink yet.
				uiField({ id: "peer-hidden", signed: true, label: "Signed by Maria" }),
			]
		)
		expect(overlays.map(overlay => [overlay.id, overlay.signed, overlay.muted])).toEqual([
			["own-open", false, true],
			["peer-open", false, true],
			["peer-hidden", false, true],
		])
		expect(overlays[0]?.label).toContain("Awaiting signature")
	})

	it("shows the signer's own marks together with the other parties' completed ink", () => {
		const overlays = signedAppearanceOverlays(
			[uiField({ id: "enp", signed: true, signatureValue: "Elena Reyes" })],
			[uiField({ id: "principal", signed: true, signatureValue: "data:image/png;base64,QQ==" })]
		)
		expect(overlays.map(overlay => [overlay.id, overlay.signed, overlay.signatureValue])).toEqual([
			["enp", true, "Elena Reyes"],
			["principal", true, "data:image/png;base64,QQ=="],
		])
	})
})
