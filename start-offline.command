#!/bin/bash
# Double-click on macOS to open the slideshow from this folder without internet.
# Live polls need internet; without it the poll slides ask for a show of hands.
cd "$(dirname "$0")"
( sleep 1; open "http://localhost:8000/slides/" ) &
python3 -m http.server 8000 --bind 127.0.0.1
