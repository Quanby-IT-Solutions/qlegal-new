import { describe, expect, it } from "vitest"

import { applyLayout, buildLayout, roundTripPlacement, type FieldLayout } from "./field-geometry"

const A4 = { width: 595, height: 842 }

describe("field geometry", () => {
	it("round-trips page, x, y, width, height and rotation on the same page size", () => {
		const fields = [
			{
				id: "sig",
				type: "SIGNATURE",
				label: "Signature",
				required: true,
				options: [],
				position: { x: 72, y: 140, pageNumber: 1 },
				size: { width: 160, height: 48 },
				rotation: 90 as const,
				recipientId: "role-a",
			},
			{
				id: "date",
				type: "DATE",
				label: "Date",
				required: false,
				position: { x: 72, y: 200, pageNumber: 2 },
				size: { width: 120, height: 24 },
				recipientId: "role-b",
			},
		]
		const recipients = [
			{ id: "role-a", name: "Principal" },
			{ id: "role-b", name: "Witness" },
		]

		const layout = buildLayout({ fields, recipients, pageSize: A4 })
		expect(
			layout.fields.map(field => [
				field.pageNumber,
				field.x,
				field.y,
				field.width,
				field.height,
				field.rotation ?? 0,
			])
		).toEqual([
			[1, 72, 140, 160, 48, 90],
			[2, 72, 200, 120, 24, 0],
		])

		const reloaded = roundTripPlacement({
			fields,
			recipients,
			pageSize: A4,
			pageCount: 2,
		})
		expect(
			reloaded.map(field => ({
				id: field.id,
				page: field.position.pageNumber,
				x: field.position.x,
				y: field.position.y,
				w: field.size.width,
				h: field.size.height,
				rotation: field.rotation ?? 0,
				recipientId: field.recipientId,
			}))
		).toEqual([
			{ id: "sig", page: 1, x: 72, y: 140, w: 160, h: 48, rotation: 90, recipientId: "role-a" },
			{ id: "date", page: 2, x: 72, y: 200, w: 120, h: 24, rotation: 0, recipientId: "role-b" },
		])
	})

	it("keeps a field whose recipient is not in the current list", () => {
		const orphan = {
			id: "kept",
			type: "TEXT",
			label: "Note",
			required: false,
			options: [] as string[],
			position: { x: 40, y: 50, pageNumber: 1 },
			size: { width: 80, height: 24 },
			recipientId: "former-signer",
		}
		const current = {
			id: "live",
			type: "SIGNATURE",
			label: "Sign",
			required: true,
			options: [] as string[],
			position: { x: 72, y: 140, pageNumber: 1 },
			size: { width: 160, height: 48 },
			recipientId: "new-signer",
		}
		const reloaded = roundTripPlacement({
			fields: [orphan, current],
			recipients: [{ id: "new-signer", name: "New signer" }],
			pageSize: A4,
			pageCount: 1,
		})
		expect(reloaded.map(field => field.id)).toEqual(["kept", "live"])
		expect(reloaded[0]).toMatchObject({
			recipientId: "former-signer",
			position: { x: 40, y: 50, pageNumber: 1 },
		})
	})

	it("applies a saved layout onto a different recipient list with the same coordinates", () => {
		const layout: FieldLayout = {
			sourcePage: A4,
			roles: [
				{ index: 0, label: "Principal" },
				{ index: 1, label: "Witness" },
			],
			fields: [
				{
					type: "INITIAL",
					label: "Initials",
					required: true,
					options: [],
					roleIndex: 1,
					pageNumber: 1,
					x: 400,
					y: 700,
					width: 80,
					height: 36,
					rotation: 180,
				},
			],
		}
		const applied = applyLayout({
			layout,
			recipients: [
				{ id: "new-principal", name: "Ana" },
				{ id: "new-witness", name: "Ben" },
			],
			pageSize: A4,
			pageCount: 1,
		})
		expect(applied.skipped).toEqual([])
		expect(applied.fields[0]).toMatchObject({
			recipientId: "new-witness",
			position: { x: 400, y: 700, pageNumber: 1 },
			size: { width: 80, height: 36 },
			rotation: 180,
		})
	})
})
