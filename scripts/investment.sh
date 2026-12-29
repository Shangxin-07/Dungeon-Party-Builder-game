#!/usr/bin/env bash
# Run one policy at a time so campaign state and metrics never leak across arms.
set -euo pipefail
for arm in ${4:-six eight forge twelve farm}; do
  policy=push
  extra=()
  case "$arm" in
    six) size=6 ;;
    eight) size=8 ;;
    forge) size=8; extra=(--forge --masterworks) ;;
    twelve) size=12 ;;
    courses) size=12; extra=(--courses) ;;
    farm) size=6; policy=1 ;;
    *) echo "Unknown policy $arm" >&2; exit 1 ;;
  esac
  if [[ $policy == push ]]; then extra+=(--follow-clues --first-stone --maintain --through); fi
  node --import tsx scripts/days.ts --campaign --gate-opening --parties --build --investigate --review --expansion \
    --policy "$policy" --crew-size "$size" --investment --command-limit --pay-advances --maintain-gear --specialists \
    --seed "${1:-45}" --runs "${2:-1}" --days "${3:-250}" "${extra[@]}" |
    sed -n "s/^Investment /$arm /p"
done
