#!/bin/sh
# Assemble index.html from src/ + mahjong-kit (engine.js = global MJ, tiles.js = global Tiles).
# The kit code is poured into the <script data-mj="..."> markers by the kit's inline.ps1.
cd "$(dirname "$0")"
KIT=../.claude/skills/mahjong-kit
{
  cat src/head.html
  echo '<script data-mj="engine"></script>'
  echo '<script>'; cat src/engine.js; echo '</script>'
  echo
  echo '<script data-mj="tiles"></script>'
  echo '<script data-mj="profile"></script>'
  echo '<script data-mj="furigana"></script>'
  echo
  echo '<script>'; cat src/app.js; echo '</script>'
} > index.html
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$KIT/scripts/inline.ps1" index.html
