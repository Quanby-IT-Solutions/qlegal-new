import { Socket } from "node:net"

const host = process.env.CLAMAV_HOST?.trim() || "clamav"
const port = Number(process.env.CLAMAV_PORT ?? "3310")
const socket = new Socket()
const timeout = setTimeout(() => socket.destroy(new Error("ClamAV healthcheck timed out")), 5_000)

socket.once("error", () => process.exit(1))
socket.on("data", data => {
	if (data.toString("utf8").replace(/\0/g, "").trim() === "PONG") process.exit(0)
	process.exit(1)
})
socket.connect(port, host, () => socket.end("zPING\0"))
process.once("exit", () => clearTimeout(timeout))
