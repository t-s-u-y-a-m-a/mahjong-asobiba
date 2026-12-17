#!/bin/sh
# Local preview only (adds the skeleton the Artifact publish adds). Not published.
cd "$(dirname "$0")" && sh build.sh && { printf '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0}[hidden]{display:none!important}</style></head><body>'; cat index.html; printf '</body></html>'; } > preview.html
