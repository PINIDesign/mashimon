# פרסום משיבון

אפליקציית תא קולי פרטי (הקלטה / האזנה / מחיקה).

## לסוכן Cursor

1. `npm install`
2. `env -u DATABASE_URL npm run dev -- --port 3456 --hostname 127.0.0.1`
3. חכו ל־HTTP 200 ב־`http://127.0.0.1:3456`
4. קראו ל־`publish-app` עם:
   - `project_dir`: `.`
   - `suggested_slug`: `mashimon`
   - `note`: `משיבון פרטי בסגנון תא קולי: הקלטת הודעות, האזנה ומחיקה.`
   - `preview_url`: `http://127.0.0.1:3456`
5. בקשו מהמשתמש לאשר ובחלון הפרסום לבחור **Private / פרטי**
