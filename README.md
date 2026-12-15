# Dialboard

Website for [getdialboard.com](https://getdialboard.com), company sign-in (getdialboard.com/login → getdialboard.com/yourcompany),
and the private lead tracker behind the demo form.

```
index.html            the landing page
login.html            sign in, create an account, confirm email, set up or join a company
app.html              a company's Dialboard (opened as getdialboard.com/<company>)
404.html              routes getdialboard.com/<company> and /admin; real 404 for anything else
css/styles.css        landing page styles
css/app.css           sign-in and company page styles
js/config.js          site settings: lead tracker URL, Firebase settings, staff emails
js/main.js            landing page: scroll animations, demos, demo form
js/fb.js              everything that talks to Firebase
js/login.js           the sign-in page
js/app.js             the company account page (overview, team, billing, downloads, support, account, settings) and the staff list
downloads/            put the Android app and Chrome sidebar files here
js/vendor/firebase.js Firebase's own code (v13.5.1), bundled so nothing loads from elsewhere
firebase/             security rules, and tests that prove them
assets/               video and screenshots
CNAME                 tells GitHub Pages to serve getdialboard.com
.nojekyll             serve files as-is
apps-script/          the lead tracker (runs in Google Apps Script, not on GitHub)
  Code.gs             saves form requests, serves your CRM page
  crm.html            the CRM page
  appsscript.json     project settings
```

Nothing in this repo is secret. The Firebase settings in `js/config.js` are meant to be public:
the security rules in `firebase/firestore.rules` are what keep each company's data private. The CRM passcode lives only in Apps Script's
script properties (stored salted and hashed), and the leads live in your private Google Sheet.

## 1. Lead tracker (Google Apps Script)

1. In your **Dialboard** Google account, create a Google Sheet named `Dialboard Leads`.
2. **Extensions > Apps Script.** Replace `Code.gs` with `apps-script/Code.gs`.
   Add an HTML file named `crm` and paste in `apps-script/crm.html`.
   Optional: Project Settings > tick "Show appsscript.json" and paste in `apps-script/appsscript.json`.
3. **Project Settings > Script properties:**
   - `SET_PASSCODE` = a passcode of 12+ characters you don't use anywhere else
   - `NOTIFY_EMAIL` = where new-lead emails go (optional, defaults to your account)
4. Select `setup` in the function menu, click **Run**, and approve the permissions.
   It hashes the passcode and deletes the plain one.
5. **Deploy > New deployment > Web app.** Execute as: **Me**. Who has access: **Anyone**.
   Copy the web app URL.

Open that URL to use your CRM. It only opens when you're signed into the Google account
that owns the script, and then asks for your passcode. Turn on 2-step verification for that account.

To change the passcode later: set `SET_PASSCODE` again and re-run `setup` (this signs out every device).
After editing the code, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

## 2. Website (GitHub Pages)

1. Paste the web app URL into `js/config.js` as `leadsUrl` and commit.
2. Repo **Settings > Pages**: Source **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Custom domain: `getdialboard.com` (the `CNAME` file already sets it), then tick **Enforce HTTPS**
   once the certificate is ready.
4. At your domain registrar, add DNS records:
   - `A` records for `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` record for `www`: `<your-github-username>.github.io`

Test it: send the form from the live site and check the lead shows up in your CRM.

## 3. Company sign-in (Firebase, free plan)

1. Go to [console.firebase.google.com](https://console.firebase.google.com) with your Dialboard Google account
   and **Add project** (Google Analytics not needed).
2. **Build > Authentication > Get started > Email/Password**: turn on Email/Password (leave "Email link" off).
   - **Settings > Authorized domains**: add `getdialboard.com`.
   - **Settings > Password policy**: require at least 10 characters.
   - **Settings > User actions**: leave "Email enumeration protection" on.
   - **Templates**: set the sender name to "Dialboard" and edit the wording if you like. Optional: "Customize domain"
     so the emails come from `noreply@getdialboard.com` instead of a firebaseapp.com address (it walks you through the DNS records).
3. **Build > Firestore Database > Create database**: production mode, a US location.
   Open the **Rules** tab, paste in `firebase/firestore.rules`, and **Publish**.
4. **Project settings > General > Your apps > Web (`</>`)**: register an app (no Hosting) and copy
   `apiKey`, `authDomain`, `projectId` and `appId` into `firebase` in `js/config.js`.
5. Your staff email: it's `hello@getdialboard.com` in both `js/config.js` (`staffEmails`) and
   `firebase/firestore.rules` (`platformAdmin`). Change both if you use another one, then publish the rules again.
   Create your own account at /login with that email; after confirming it you land on **getdialboard.com/admin**,
   a list of every company where you can open one and paste in its Operations, TV display and sidebar links.
6. Extra lock (recommended): in [Google Cloud console > APIs & Services > Credentials](https://console.cloud.google.com/apis/credentials),
   open the "Browser key" Firebase created and limit it to the website `https://getdialboard.com/*`.

### How companies get in
- Someone signs up at /login with their **work email** (Gmail, Outlook and other personal addresses are refused) and confirms it.
- The first person from a company domain picks the company name and address (`getdialboard.com/callcenter15`) and becomes its admin.
  You get it in your lead tracker as "Workspace signup", then set up their Operations and paste the links in from /admin.
- Others from the same domain can **ask to join**; an admin approves them. Admins can also **invite** any work email.
- Each company only ever sees its own page, team and links. Reps don't need accounts.

### Prove the rules work (optional, needs Node and Java)
```
cd firebase
npm install
npm test
```
It starts a local Firestore, then checks that signed-out visitors, other companies, unapproved colleagues and
members without admin rights are all refused, and that the normal sign-up, join, invite and staff paths work.
To publish rules from your computer instead of pasting: `npx firebase login`, `npx firebase use --add`, `npm run deploy:rules`.

## 4. The company account page

Every company's page (getdialboard.com/<company>) has these tabs. Admins see all of them; other managers see the ones without a star.
- **Overview**: Operations and TV display buttons, plus copyable links for setting up a new TV.
- **Team*** : invite managers, approve join requests, make admins, remove people.
- **Billing*** : plan, trial countdown, "Start my subscription" and "Invoices & card".
- **Downloads**: the Chrome rep sidebar and the Android app, with install steps.
- **Support**: a message form that lands in your lead tracker as a "Support request" and emails you, plus your email, phone and booking link.
- **Account**: change name, change password (signs out every other device), reset by email, sign out, leave the team, delete the account.
- **Settings*** : company name and the Operations / TV / sidebar links.

### Taking payments (Stripe)
1. Create a [Stripe](https://dashboard.stripe.com) account and a **Product** with a monthly price.
2. **Payment Links > New**: pick that price and copy the `https://buy.stripe.com/...` link into `billing.paymentLink` in `js/config.js`.
   Each company's button adds their address as `client_reference_id` and their email, so every payment in Stripe shows which company paid.
3. **Settings > Billing > Customer portal**: turn it on, allow updating cards, invoices and cancelling, and copy the **login link**
   (`https://billing.stripe.com/p/login/...`) into `billing.portalUrl`.
4. Set `billing.price` to the price text everyone sees (e.g. `$199 / month per floor`).
5. When a company pays, open their page from /admin, go to **Billing** and set the status to **Active** with the renewal date.
   For a custom deal, give them their own Payment Link there; it replaces the standard one just for them.
   Only you (staff) can change a company's plan: their admins can see it but not edit it.

### App downloads
Put the files in `downloads/` (or a GitHub Release) and set `downloads.android` and `downloads.extension` in `js/config.js`.
Until then, the buttons say "Ask us for it" and open the Support tab.

### Contact details
Set `contact.email`, `contact.phone` and `contact.bookCallUrl` (Calendly, Google Calendar booking page, etc.) in `js/config.js`.

## Optional: push the Apps Script code from your computer

With [clasp](https://github.com/google/clasp): `npm i -g @google/clasp`, then `clasp login`.
In `apps-script/`, create `.clasp.json` containing `{"scriptId": "<your script ID>"}`
(Apps Script > Project Settings > IDs), then run `clasp push` after each change.
`.clasp.json` is git-ignored.
