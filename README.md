# Payslip portal — setup (about 20–30 minutes, once)

## A. Firebase (free "Spark" plan)
1. https://console.firebase.google.com → open (or create) your project.
2. **Build → Authentication → Get started → Sign-in method**: enable **Email/Password** and **Google**.
3. **Build → Firestore Database → Create database** → production mode → location `asia-southeast1`.
4. Firestore → **Rules** tab: paste everything from `firestore.rules`, **Publish**.
5. `config.js` and `firestore.rules` already contain your Firebase values and Google email.

The apiKey is meant to be public. Your data is protected by the rules in step 4.
6. Firestore → **Indexes** tab → **Composite** → **Create index**: Collection ID `payslips`; field `empId` Ascending; field `payDate` Descending; Query scope **Collection** → **Create**. Wait until it says *Enabled*.

Employees see their latest payslip and the 4 before it. Older ones stay stored.

## B. GitHub Pages
1. GitHub → **New repository** (e.g. `payslip`) → **Public** (free Pages needs public).
2. **Add file → Upload files** → drag in all the website files → **Commit**.
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
4. Your permanent link: `https://YOUR-USERNAME.github.io/payslip/` — this is what you give employees.
5. Back in Firebase: **Authentication → Settings → Authorized domains → Add** `YOUR-USERNAME.github.io`.

**Never upload a real payroll or masterlist file to GitHub.** The repository is public. Payroll goes in only through the website's Upload tab.

## C. Google Sheet sync
1. https://console.cloud.google.com → select the same project → search **Google Sheets API** → **Enable**.
2. Keep your sheet private. Your Google account just needs to be able to open it.
3. Already set to your sheet: tab `TECDIA`, IDs in column `G`. Family name is column `H`, first name column `I`.
4. Sharing must be **Restricted**, not "Anyone with the link".
5. The first sync may show "Google hasn't verified this app" — it is your own app: Advanced → continue.
(If you'd rather skip this, upload the masterlist as Excel/CSV in the Backend tab.)

## D. First run
1. Open your link → **Admin sign in (Google)**.
2. **Backend**: sync the masterlist, set your design, **Save design**.
3. **Download codes (CSV)** and give each employee *only their own* code.
4. **Upload Payroll**: choose the Excel file. Check **Column matching** and **Preview first payslip** against the spreadsheet. Press **Save mapping** to keep your corrections.
5. Employee: open link → **Register** (ID + code + new password) → **Sign in** → pick payroll date → Save as PDF or Print.
6. To add an uploader: Backend → **Add an uploader by ID number**, type the ID. Within 24 hours they tap **Register** (code left empty) and choose a password, then use **Upload payroll** on the front page.

## Things to know
- **Forgot password:** Backend → *Reset* beside their ID → give them the new code.
- **Resigned employee:** remove from the masterlist and sync → choose *Remove access*.
- **Free limits:** about 50,000 reads and 20,000 writes per day; 1 payslip = 1 write.
- **Mass registration:** Firebase limits new accounts from one internet connection (about 100 per hour).
- **Phones:** if Save as PDF does nothing inside Messenger/Viber, open the link in Chrome or Safari.
