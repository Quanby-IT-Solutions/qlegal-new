FROM nginx:1.27-alpine

RUN apk add --no-cache wget

COPY staging-edge.conf /etc/nginx/conf.d/default.conf

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
	CMD wget --no-verbose --tries=1 --spider http://127.0.0.1/healthz || exit 1

EXPOSE 80
