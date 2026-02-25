#!/bin/sh
exec npm run dev -- --host 0.0.0.0 --port ${VITE_DEV_PORT:-5173}
