/**
 * QUA-622: the acts the backend actually returns for sealed QSIGN, repaired and lobby-located acts
 * (written by qsign-enb-gaps.postgres.spec.ts from a real Postgres) go through the web mapper, the
 * print view and the CSV, and all three name the same location the book PDF does.
 *
 * Skips unless QUA622_ACTS_DIR points at that spec's output directory. Set QUA622_HTML_OUT to also
 * write the print HTML for each act there.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
	notarialBookLocationLabel,
	type RegistryAct as ApiAct,
	type UserProfile,
} from "@repo/contracts"

import { generateCsvContent } from "./fixtures"
import { mapApiRegistryActToRow } from "./map-api-registry-act"
import { buildNotarialRegisterHtml } from "./notarial-register-export"

// eslint-disable-next-line no-restricted-properties -- test-only switch, not app config
const dir = process.env.QUA622_ACTS_DIR
const suite = dir ? describe : describe.skip

const PH = "All parties are within the Philippines"
const profile = {
	name: "Elena Cruz",
	namePrefix: null,
	rollNumber: "12345",
	commissionNumber: "NPN-1",
	rollDate: null,
	commissionExpiry: null,
	officeAddress: "Pasay",
} as UserProfile

const cases = [
	{ file: "qua622-qsign-appointment-location", place: "Makati City" },
	{ file: "qua622-repaired-appointment-location", place: "Makati City" },
	{ file: "qua622-lobby-precedence", place: "Within the Philippines (Cebu City, Cebu)" },
	{ file: "qua622-empty-location", place: null },
] as const

suite("QUA-622 acts from the API: detail, print view and CSV name one location", () => {
	for (const { file, place } of cases) {
		it(file, () => {
			const [api] = JSON.parse(readFileSync(join(dir!, `${file}.acts.json`), "utf8")) as ApiAct[]
			const row = mapApiRegistryActToRow(api!)

			// Detail: the place, or the book's statement.
			expect(row.location).toBe(place ?? PH)
			expect(notarialBookLocationLabel(api!)).toBe(place ?? PH)

			// Print view.
			const html = buildNotarialRegisterHtml([row], {
				profile,
				assetOrigin: "https://example.test",
			})
			expect(html).toContain(PH)
			if (place) {
				expect(html).toContain(place)
				expect(html).toContain(`<li>${PH}</li><li>${place}</li>`)
			} else {
				expect(html).toContain(`<ul><li>${PH}</li></ul>`)
			}

			// CSV.
			const csv = generateCsvContent([row])
			expect(csv).toContain(place ? `${PH}; ${place}` : PH)
			if (!place) expect(csv).not.toContain(`${PH};`)

			// eslint-disable-next-line no-restricted-properties -- test-only switch, not app config
			const out = process.env.QUA622_HTML_OUT
			if (out) {
				if (!existsSync(out)) mkdirSync(out, { recursive: true })
				writeFileSync(join(out, `${file}.print.html`), html)
				writeFileSync(join(out, `${file}.csv`), csv)
			}
		})
	}
})
