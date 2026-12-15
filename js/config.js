// Dialboard site settings. Everything here is safe to be public.
window.DIALBOARD_CONFIG = {
  // Your lead tracker: Apps Script web app URL (Deploy > Manage deployments > Web app URL).
  // Demo requests, new company sign-ups and customer support messages all land there.
  leadsUrl: "https://script.google.com/macros/s/AKfycbwyfuymie_8YYsz0DSucppQvwP1NUGLcLSaZ9Yz9ki7Q916VMpT_jpKggUOvRkCQHmLJQ/exec",

  // Firebase > Project settings > General > Your apps > Web app > Config.
  // These values are meant to be public: your security rules are what protect the data.
  firebase: {
    apiKey: "AIzaSyDvfsjQzy5qn6p-W9rhFP7RVqP0A28ksIg",
    authDomain: "dialboard-9db47.firebaseapp.com",
    projectId: "dialboard-9db47",
    appId: "1:970191660973:web:cad2a225efd24eae88a324"
  },

  // Dialboard staff who can see every company at getdialboard.com/admin.
  // Must match the list in firebase/firestore.rules.
  staffEmails: ["hello@getdialboard.com"],

  // Your web address, and whether each client's own subdomain (acme.getdialboard.com) is live. Turn this on after the
  // Cloudflare step is done (see your setup guide). Until then, clients see getdialboard.com/acme.
  domain: "getdialboard.com",
  subdomains: false,

  // "Continue with Google". Turn this on after enabling Google in Firebase > Authentication > Sign-in method.
  googleSignIn: false,

  // The Chrome sidebar's id. The sign-on page only sends people back to this one.
  extensionId: "kokcmahbndnaamhfecnnjfkmoehhpccd",

  // Website traffic: your Cloudflare Web Analytics token (no cookies). Empty = off.
  cloudflareAnalytics: "",

  // Payments (Stripe). Card details never touch your site.
  billing: {
    trialDays: 7,
    // Stripe > Payment Links > your subscription link (https://buy.stripe.com/...).
    // Used for every company unless you set a custom one for them at /admin.
    paymentLink: "https://buy.stripe.com/4gM3cvf9B1I19H8cMDbfO00",
    // Stripe > Settings > Billing > Customer portal > "Login link" (https://billing.stripe.com/p/login/...).
    // Lets customers update their card, see invoices and cancel.
    portalUrl: "",
    // Shown on the Billing tab when a company has no custom price, e.g. "$399 one-time".
    price: "$399 one-time"
  },

  // App downloads shown on every company's Downloads tab. Put the files in /downloads (or GitHub Releases).
  downloads: {
    android: "/downloads/Dialboard.apk",     // e.g. "/downloads/Dialboard.apk"
    extension: ""    // e.g. "/downloads/Dialboard-Sidebar.zip"
  },

  // How customers reach you.
  contact: {
    email: "hello@getdialboard.com",
    phone: "",       // e.g. "(512) 555-0100"
    bookCallUrl: ""  // e.g. a Calendly or Google Calendar booking link
  }
};
