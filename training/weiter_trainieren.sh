#!/bin/sh
# Trainiert das aktuelle Modell weiter – mit allen echten Daten und den Korrekturen aus corrections/.
# Übernimmt das Ergebnis nur, wenn es auf den Prüfzeilen besser ist, und exportiert es dann für die App.
#
#   ./weiter_trainieren.sh                 # 4000 Schritte (CPU: ca. 1 Stunde)
#   STEPS=16000 LR=3e-4 ./weiter_trainieren.sh
set -e
cd "$(dirname "$0")"
PY=${PYTHON:-python3}
STEPS=${STEPS:-4000}
LR=${LR:-1.5e-4}
THREADS=${THREADS:-3}

[ -f corpus/g2229.txt ] || sh get_corpus.sh
$PY train.py --init checkpoints/model.pt --real swiss,bozen_train,mkn,senat,dresden,regesta,kurrent19 --real-ratio 0.7 \
  --corrections corrections --steps "$STEPS" --lr "$LR" --tag neu_ --workers 1 --threads "$THREADS" | tee train_neu.log

BEST=$($PY evaluate.py checkpoints/model.pt checkpoints/neu_best.pt | tee /dev/stderr | sed -n 's/^BESTER //p')
if [ "$BEST" = "checkpoints/neu_best.pt" ]; then
  cp checkpoints/neu_best.pt checkpoints/model.pt
  $PY export.py checkpoints/model.pt
  echo "Neues Modell übernommen und nach models/ exportiert."
else
  echo "Kein Fortschritt – bisheriges Modell bleibt."
fi
