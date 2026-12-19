#!/bin/sh
# Lädt das gemeinfreie Textkorpus (Project Gutenberg) für das Training.
cd "$(dirname "$0")/corpus" || exit 1
for id in 6498 2229 5323 22367 19460 7205 34811 2407 2499 6343 47804; do
  [ -f "g$id.txt" ] || curl -sL -o "g$id.txt" "https://www.gutenberg.org/cache/epub/$id/pg$id.txt"
done
echo "Korpus bereit: $(ls g*.txt | wc -l) Texte"
