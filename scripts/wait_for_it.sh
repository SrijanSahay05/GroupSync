#!/usr/bin/env bash
# ============================================================================
# FORGE — TCP Readiness Poller
# Usage: ./wait_for_it.sh host:port [-t timeout]
# ============================================================================
set -euo pipefail

TIMEOUT=30
HOST=""
PORT=""

usage() {
    echo "Usage: $0 host:port [-t timeout]"
    echo "  -t TIMEOUT  Timeout in seconds (default: 30)"
    exit 1
}

# Parse arguments
if [ $# -eq 0 ]; then
    usage
fi

HOSTPORT="$1"
shift

HOST="${HOSTPORT%%:*}"
PORT="${HOSTPORT##*:}"

while [ $# -gt 0 ]; do
    case "$1" in
        -t)
            TIMEOUT="$2"
            shift 2
            ;;
        *)
            usage
            ;;
    esac
done

if [ -z "$HOST" ] || [ -z "$PORT" ]; then
    echo "Error: Invalid host:port format"
    usage
fi

echo "Waiting for ${HOST}:${PORT} (timeout: ${TIMEOUT}s)..."

start_ts=$(date +%s)
while :; do
    if (echo > /dev/tcp/${HOST}/${PORT}) >/dev/null 2>&1; then
        end_ts=$(date +%s)
        echo "${HOST}:${PORT} is available after $((end_ts - start_ts)) seconds"
        break
    fi

    current_ts=$(date +%s)
    elapsed=$((current_ts - start_ts))

    if [ "$elapsed" -ge "$TIMEOUT" ]; then
        echo "Timeout reached: ${HOST}:${PORT} is not available after ${TIMEOUT} seconds"
        exit 1
    fi

    sleep 1
done
