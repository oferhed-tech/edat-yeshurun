#!/usr/bin/env bash
# מתקין את ה-APK על המכשיר המדומה, פותח כל מסך במצב הדגמה (התקנה נקייה = בלי חיבור לגיליון) ומצלם.
set -u
APK_DIR="$1"; OUT="$2"; mkdir -p "$OUT"
PKG=com.oferhed.edatyeshurun
adb install -r "$(ls "$APK_DIR"/*.apk | head -1)" || exit 1
adb logcat -c
fail=0
adb shell am start -W -n $PKG/.MainActivity --es start home >/dev/null
sleep 20
for s in home shabbat pay aliyah people card debtors events evform hall reports expense payroll more setup; do
  adb shell am start -n $PKG/.MainActivity --es start "$s" >/dev/null
  sleep 5
  adb exec-out screencap -p > "$OUT/android-$s.png"
done
adb logcat -d > "$OUT/logcat.txt"
if grep -E "Uncaught|chromium.*Console.*ERROR" "$OUT/logcat.txt" | grep -i "edat-yeshurun" ; then echo "JavaScript errors in the app"; fail=1; fi
if ! adb shell pidof $PKG >/dev/null; then echo "The app is not running (crashed?)"; fail=1; fi
grep -E "FATAL EXCEPTION" -A5 "$OUT/logcat.txt" && fail=1
for f in "$OUT"/android-*.png; do [ -s "$f" ] || { echo "Empty screenshot $f"; fail=1; }; done
exit $fail
