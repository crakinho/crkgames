#!/usr/bin/env bash
# Announcer lines: espeak-ng + MBROLA Brazilian male voice (br3), then a 90s console chain:
# telephone-ish band, a little grit, stadium PA slap, 22 kHz mono.
# Needs: espeak-ng, mbrola, mbrola-br3, ffmpeg.   Usage: tools/generate-assets/announcer.sh [outdir]
set -euo pipefail
OUT="${1:-public/assets/audio}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
VOICE=mb-br3

# key | text | speed (wpm) | pitch (0-99)
LINES=$(cat <<'L'
vox_title|Pérféquiti! Noventa!|150|62
vox_kickoff|Bola rolando!|175|68
vox_goalkick|Saque do goleiro!|170|64
vox_corner|Escanteio!|165|70
vox_throwin|Lateral!|170|62
vox_freekick|Falta!|160|66
vox_penalty|Pênalti!|150|78
vox_save|Defendeu!|170|74
vox_post|Na trave!|160|80
vox_wide|Pra fora!|165|60
vox_end|Fim de jogo!|150|60
L
)

chain="highpass=f=190,lowpass=f=6200,acompressor=threshold=0.12:ratio=6:attack=3:release=80:makeup=2.5,acrusher=bits=11:mode=log:mix=0.3:aa=1,aecho=0.85:0.45:55|110:0.22|0.12,aresample=22050"

render () { # key text speed pitch
  espeak-ng -v "$VOICE" -s "$3" -p "$4" -a 180 -w "$TMP/$1.raw.wav" "$2"
  ffmpeg -nostdin -v error -y -i "$TMP/$1.raw.wav" -af "$chain,loudnorm=I=-14:TP=-2:LRA=7" -ar 22050 -ac 1 -c:a pcm_s16le "$OUT/$1.wav"
}

while IFS='|' read -r key text speed pitch; do render "$key" "$text" "$speed" "$pitch"; done <<< "$LINES"

# GOL: the long held vowel. Slow take, then the vowel (middle of the word) stretched in time
# with pitch kept, a rise in pitch for the shout, and the word cut back in at the end.
espeak-ng -v "$VOICE" -s 90 -p 85 -a 190 -w "$TMP/gol.wav" "gol"
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/gol.wav")
A=$(python3 -c "print(round($D*0.22,3))"); B=$(python3 -c "print(round($D*0.62,3))")
ffmpeg -nostdin -v error -y -i "$TMP/gol.wav" -filter_complex \
  "[0]atrim=0:$A,asetpts=N/SR/TB[a];[0]atrim=$A:$B,asetpts=N/SR/TB,atempo=0.5,atempo=0.5,atempo=0.6,vibrato=f=5.5:d=0.18,volume=1.15[b];[0]atrim=$B,asetpts=N/SR/TB[c];[a][b][c]concat=n=3:v=0:a=1[g]" \
  -map "[g]" "$TMP/gol_long.wav"
ffmpeg -nostdin -v error -y -i "$TMP/gol_long.wav" -af "$chain,loudnorm=I=-13:TP=-2:LRA=7" -ar 22050 -ac 1 -c:a pcm_s16le "$OUT/vox_goal.wav"
