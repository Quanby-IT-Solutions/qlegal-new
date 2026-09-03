# Document converter (Gotenberg) — deployment request

**For:** DevOps · **Raised by:** mobile/backend · **Blocks:** DOC-1 uploads of Word documents
· **Status:** running locally, absent from staging and production

## What we need

One container and one environment variable, on **staging and production**.

```yaml
gotenberg:
  image: gotenberg/gotenberg:8
  expose:
    - "3202"          # no published port — see "Why it must not be public"
  healthcheck:
    test: ["CMD-SHELL", "curl -fsS http://localhost:3200/health || exit 1"]
    interval: 30s
    timeout: 10s
    retries: 5
    start_period: 20s
  restart: unless-stopped
  networks:
    - <the same network the backend is on>
```

And on the **backend** service:

```
DOCUMENT_CONVERTER_URL=http://gotenberg:3202
```

That is the whole change. No credentials, no external account, no licence. The image is
public on Docker Hub.

This is already working in `docker-compose.yml` for local development — the service block
above is copied from it. It is **not** in `docker-compose.staging.yml` or
`docker-compose.production.yml`, which is the gap.

## Why

Clients upload Word documents for notarisation. A notarial instrument has to be a PDF by the
time an ENP sees it — an ENP cannot annotate, stamp or sign a `.docx`, and the mobile viewer
cannot render one.

The backend converts Word to PDF on receipt, using LibreOffice inside Gotenberg. Both formats
are handled:

| MIME type | Extension |
|---|---|
| `application/msword` | `.doc` |
| `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `.docx` |

`.doc` matters as much as `.docx`. It is the format clients actually arrive with, and it is
the one text-extraction libraries cannot read at all.

## What happens today without it

**Nothing breaks, and that is the problem.** The backend checks for
`DOCUMENT_CONVERTER_URL`; when it is unset it stores the original file unconverted and logs:

```
Storing application/vnd.openxmlformats-...document unconverted: DOCUMENT_CONVERTER_URL is not set
```

So a `.docx` uploaded on staging today reaches the ENP as a `.docx`. The upload succeeds, the
request is created, and the failure only surfaces when a notary opens a document they cannot
work with. Deliberate — losing the file would be worse than storing it in the wrong
format — but it is a silent degradation, and the log line above is the only signal.

Mobile currently **refuses `.doc` on the device**, before uploading, precisely because the
converter is not deployed. That client-side restriction is lifted once you confirm this is
live.

## Why it must not be public

`expose` rather than `ports`. Gotenberg accepts an arbitrary document and renders it with
LibreOffice; that is a large attack surface and it has no authentication of its own. It must
be reachable **from the backend container only**, over the internal compose network, with no
inbound route from the internet. The local definition is already set up this way — please
keep it.

There is nothing to whitelist and no outbound call: conversion happens entirely inside your
network.

## How to verify it worked

1. `docker compose ps` — the `gotenberg` service is `healthy`.
2. From the backend container: `curl -fsS http://gotenberg:3202/health` returns OK.
3. Upload a `.docx` through the app or the web client, then check the backend log for:

```
Converted application/vnd.openxmlformats-...document to application/pdf in 194ms
```

That line names the source type, the target type and the duration. Locally a small document
converts in about 200ms.

4. If it fails, the log says so rather than staying quiet:

```
Storing <mime> unconverted: <reason>
```

The request still succeeds; the document is stored in its original format.

## Sizing and limits

* Conversion is a **30 second** timeout in the backend. Anything slower is treated as failed
  and the original is stored.
* LibreOffice is memory-hungry — allow roughly **512MB–1GB** for the container. It is idle
  between conversions.
* Conversions are per-upload and short-lived; one instance is enough at current volumes.

## Apple Silicon note

If anyone runs the full local stack on an M-series Mac: `gotenberg/gotenberg:8` publishes an
arm64 image and works. A *different* service in `docker-compose.yml` — `clamav/clamav:1.4_base`
— does not, and `docker compose up` fails on that one first. Unrelated to this request, but it
is what people hit when they try to reproduce locally.

## Summary

| | |
|---|---|
| **Add** | `gotenberg/gotenberg:8` container, internal network only, no published ports |
| **Set** | `DOCUMENT_CONVERTER_URL=http://gotenberg:3202` on the backend |
| **Where** | staging **and** production |
| **Needs** | nothing external — no keys, no account, no licence |
| **Verify** | backend log shows `Converted … to application/pdf in …ms` |
| **Tell us** | once it is live, so mobile can stop refusing `.doc` on the device |
