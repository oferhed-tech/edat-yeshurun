# בית הכנסת עדת ישורון – אפליקציה

- **אתר / טלפון:** https://oferhed-tech.github.io/edat-yeshurun/ (index.html)
- **אנדרואיד:** android/ → שחרור `android-latest`
- **Windows:** windows/ → שחרור `windows-latest` (EdatYeshurun-Setup.exe)

האפליקציה מתחברת למנוע של גיליון "עדת ישורון" (Apps Script, POST עם קוד גישה). בלי חיבור היא במצב הדגמה.

## בדיקות אוטומטיות
בכל שינוי: מעבר על כל המסכים במצב הדגמה עם צילומי מסך – בדפדפן (app-test.yml), באפליקציית Windows מותקנת (windows.yml) ובמכשיר אנדרואיד מדומה (android.yml). הצילומים נשמרים כ-Artifacts של הריצה. הבדיקות לא נוגעות בנתונים אמיתיים.
