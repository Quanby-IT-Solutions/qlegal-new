import { readFileSync } from "node:fs"
import path from "node:path"

import { CONSULTATION_SLOT_TAKEN_MESSAGE } from "@repo/contracts"
import { describe, expect, it } from "vitest"

describe("principal upload QR slot conflict wiring", () => {
	const source = readFileSync(path.join(__dirname, "principal-upload-document-form.tsx"), "utf8")

	it("sets inline scheduleError when create returns the slot-taken message", () => {
		expect(source).toContain("CONSULTATION_SLOT_TAKEN_MESSAGE")
		expect(source).toContain("setScheduleError(CONSULTATION_SLOT_TAKEN_MESSAGE)")
		expect(source).toContain("toast.error(message)")
		expect(CONSULTATION_SLOT_TAKEN_MESSAGE).toContain("no longer available")
	})

	it("passes invite-locked ENP into NotarizationAppointmentCard", () => {
		expect(source).toContain("enpId={lockedEnp?.inviteToken ? lockedEnp.id : null}")
		expect(source).toContain("inviteToken={lockedEnp?.inviteToken ?? null}")
		expect(source).toContain("scheduleError={scheduleError}")
		expect(source).toContain("holdMinutes={sessionDurationMinutes}")
	})
})
