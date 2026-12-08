#!/bin/bash
if [[ -n "${1-}" ]]; then
    printf '%s' "$1" | /usr/bin/pbcopy
fi
