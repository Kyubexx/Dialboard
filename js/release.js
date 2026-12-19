export const NAMES = { server: "1 Dialboard Server", rules: "2 Firebase rules", app: "3 Company app files", sideboard: "4 Sideboard", companion: "5 Companion" };
const enc = s => new TextEncoder().encode(s);
export function readme(v, p) {
  const has = k => !!(p[k] && p[k].length), line = (k, text) => (has(k) ? "" : "NOT INCLUDED YET: ") + NAMES[k] + ". " + text;
  return [
    "Dialboard v" + v, "",
    "What is in this folder", "",
    line("server", "The code for the Dialboard Server. It runs sign-up, billing and downloads."),
    line("rules", "The Firebase rules. Open Firebase, go to Firestore Database, then Rules, paste firestore.rules and press Publish."),
    line("app", "The 8 files every company runs on. They are the same for everyone."),
    line("sideboard", "Dialboard-Sideboard.zip. Unzip it, open chrome://extensions, turn on Developer mode and press Load unpacked."),
    line("companion", "Dialboard.apk, the Android app."), "",
    "How to update", "",
    "1. Dialboard Server: in its Apps Script project, replace the Code and appsscript.json files with the ones in folder 1. Then Deploy, Manage deployments, Edit, New version.",
    "2. Firebase rules: publish folder 2 first, before anything that needs a new rule.",
    "3. Company apps: for each company, replace its files with the ones in folder 3, then Deploy, Manage deployments, Edit, New version. The address stays the same.",
    "4. Sideboard and Companion: customers download these from their own Downloads page. To change what they get, paste a new Downloads file into the Dialboard Server and deploy a new version there.", "",
    "Keep this folder private. It holds the company app, which is not for the public.", ""
  ].join("\n");
}
export function layout(v, p) {
  const root = "Dialboard v" + v + "/", files = [[root + "READ ME FIRST.txt", enc(readme(v, p))]];
  Object.keys(NAMES).forEach(k => (p[k] || []).forEach(([n, b]) => files.push([root + NAMES[k] + "/" + n, b])));
  return files;
}
