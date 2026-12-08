#!/bin/bash

scripts="$LB_ACTION_PATH/Contents/Scripts"
cache_file="$LB_CACHE_PATH/repositories.json"
legacy_file="$LB_SUPPORT_PATH/Preferences.plist"
query=${1-}
status=''

shopt -s nocasematch
if [[ "$query" =~ ^[[:space:]]*refresh[[:space:]]*$ ]]; then
    query=''
    if [[ "${LB_OPTION_LIVE_FEEDBACK:-0}" = 1 ]]; then
        status=refreshCommand
    else
        GITHUB_REPOS_REFRESH=1
    fi
fi
shopt -u nocasematch

find_gh() {
    local executable mise
    if executable=$(command -v gh) && [[ -x "$executable" ]]; then
        printf '%s\n' "$executable"
        return
    fi
    for executable in /opt/homebrew/bin/gh /usr/local/bin/gh "$HOME/.local/bin/gh"; do
        if [[ -x "$executable" ]]; then
            printf '%s\n' "$executable"
            return
        fi
    done
    for mise in "$HOME/.local/bin/mise" /opt/homebrew/bin/mise /usr/local/bin/mise; do
        if [[ -x "$mise" ]] && executable=$("$mise" which gh 2>/dev/null) &&
            [[ -x "$executable" ]]; then
            printf '%s\n' "$executable"
            return
        fi
    done
    return 1
}

fetch_repos() {
    local gh pending normalized errors
    if ! gh=$(find_gh); then
        status=missingCLI
        return
    fi

    # Only replace the previous snapshot after GitHub CLI has finished every page.
    umask 077
    if ! pending=$(/usr/bin/mktemp "$LB_CACHE_PATH/repositories.XXXXXXXX"); then
        status=cacheError
        return
    fi
    normalized="$pending.snapshot"
    errors="$pending.stderr"
    trap '/bin/rm -f "$pending" "$normalized" "$errors"' EXIT
    trap 'exit 1' HUP INT TERM

    if GH_DEBUG= GH_PROMPT_DISABLED=1 GH_NO_UPDATE_NOTIFIER=1 "$gh" api \
        'user/repos?per_page=100&sort=pushed&direction=desc&affiliation=owner,collaborator,organization_member' \
        --hostname github.com --paginate --slurp >"$pending" 2>"$errors"; then
        if ! /usr/bin/osascript -l JavaScript "$scripts/results.js" normalize "$pending" >"$normalized" 2>>"$errors"; then
            status=fetchError
        elif ! /bin/mv -f "$normalized" "$cache_file"; then
            status=cacheError
        fi
    elif /usr/bin/grep -Eqi 'gh auth login|HTTP 401' "$errors"; then
        status=signIn
    elif /usr/bin/grep -Eqi 'rate limit|HTTP 429' "$errors"; then
        status=rateLimit
    elif /usr/bin/grep -qi 'HTTP 403' "$errors"; then
        status=accessDenied
    else
        status=fetchError
    fi
    /bin/rm -f "$pending" "$normalized" "$errors"
    trap - EXIT HUP INT TERM
}

if [[ "${LB_OPTION_LIVE_FEEDBACK:-0}" != 1 ]] &&
    [[ "${GITHUB_REPOS_REFRESH:-0}" == 1 || ! -s "$cache_file" ]]; then
    fetch_repos
fi

exec /usr/bin/osascript -l JavaScript "$scripts/results.js" "$cache_file" "$legacy_file" "$query" "$status"
