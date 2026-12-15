#!/bin/sh
set -eu
ffmpeg -nostdin -n -loglevel warning -threads 4 -i "$1" -map 0:v:0 -an -sn -dn \
  -vf 'select=not(mod(n\,2))' -r 60 -fps_mode cfr -c:v libx264 -threads 6 \
  -preset veryfast -crf 16 -maxrate 30M -bufsize 60M -profile:v high -level:v 4.2 \
  -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -g 120 -video_track_timescale 120000 -movie_timescale 120000 -movflags +faststart "$2"
