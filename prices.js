// מחירון אירועים – המקום היחיד במסכים שבו מעדכנים מחיר (משמש את event.html ואת "אירוע חדש" באפליקציה).
// המחיר שנרשם בפועל מהטופס הציבורי נקבע במנוע (EVENT_PRICES_ ב-Apps Script), ולכן מעדכנים גם שם.
// day: 'shabbat' = רק ביום שבת, 'weekday' = רק ביום חול. who: שם נוסף שחובה למלא.
const EVENT_PRICES=[
 {group:'🕯 אזכרה',type:'אזכרה / כיבוד',label:'כיבוד',price:200},
 {group:'🕯 אזכרה',type:'אזכרה / סעודה',label:'סעודה',price:1600},
 {group:'📖 בר מצווה – יום חול',type:'בר מצווה יום חול / כיבוד',label:'כיבוד קל',price:500,day:'weekday',who:'שם חתן הבר מצווה'},
 {group:'📖 בר מצווה – שבת חתן בוקר',type:'בר מצווה שבת חתן / כיבוד',label:'כיבוד קל',price:500,day:'shabbat',who:'שם חתן הבר מצווה'},
 {group:'📖 בר מצווה – שבת חתן בוקר',type:'בר מצווה שבת חתן / סעודה',label:'סעודה',price:1600,day:'shabbat',who:'שם חתן הבר מצווה'},
 {group:'💍 חתונה – שבת חתן',type:'שבת חתן חתונה / כיבוד',label:'כיבוד קל',price:500,day:'shabbat',who:'שם החתן'},
 {group:'💍 חתונה – שבת חתן',type:'שבת חתן חתונה / סעודה',label:'סעודה',price:1600,day:'shabbat',who:'שם החתן'},
 {group:'👶 ברית',type:'ברית ללא סעודה',label:'ללא סעודה',price:0},
 {group:'👶 ברית',type:'ברית / סעודה',label:'עם סעודה',price:2000}
];
const priceTxt=n=>Number(n)?Number(n).toLocaleString('he-IL')+' ₪':'ללא עלות';
const priceName=p=>p.group.replace(/^\S+ /,'')+' – '+p.label;
