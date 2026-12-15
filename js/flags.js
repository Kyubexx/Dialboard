// What each workspace can switch on or off, what each person can do, and the sign-up questions.
// No Firebase in here, so the site, the tests and Operations all share one definition.

// paid: "android" | "extension" means it only works once that add-on is paid for (set by staff at /admin).
export const FLAGS = [
  { id: "salesBoard", group: "Boards", name: "Sales board", hint: "Today's sales by rep and product on the TVs", on: true },
  { id: "keepBoard", group: "Boards", name: "Keep the last board up", hint: "Before the first sale, show the last day that had sales, labeled \"Yesterday\" or the date", on: true },
  { id: "inventory", group: "Boards", name: "Inventory & targets", hint: "What's left to sell, counting down with each sale", on: false },
  { id: "celebrations", group: "Recognition", name: "Sale celebrations", hint: "A few seconds on the TV for every sale", on: true },
  { id: "repSongs", group: "Recognition", name: "Rep songs", hint: "Each rep's own song plays with their sale", on: false },
  { id: "firstTo3", group: "Recognition", name: "First to 3", hint: "Tag and celebrate the first rep to reach 3 sales each day", on: true },
  { id: "incentives", group: "Recognition", name: "Gifts & incentives", hint: "Track who won what, what it's worth and whether it's been paid", on: false },
  { id: "trivia", group: "Games", name: "Trivia", hint: "Push questions to the floor; reps answer in one tap", on: false },
  { id: "powerups", group: "Games", name: "Trivia power-ups", hint: "50/50, Hijack, Shield and the Wheel", on: false, needs: "trivia" },
  { id: "bingo", group: "Games", name: "Product bingo", hint: "Squares mark themselves from real sales", on: false },
  { id: "scripts", group: "Rep tools", name: "Call scripts", hint: "Branching script and objection handling", on: false },
  { id: "callbacks", group: "Rep tools", name: "Callbacks", hint: "Reps book callbacks; managers see what's overdue", on: false },
  { id: "chat", group: "Rep tools", name: "Floor chat", hint: "Preset requests from reps to managers", on: false },
  { id: "macros", group: "Rep tools", name: "Macros", hint: "Hotkeys and voice commands in the sidebar", on: false, paid: "extension" },
  { id: "slackPaste", group: "Sales entry", name: "Add sales from Slack", hint: "Send a sale message from Slack straight into Operations", on: false },
  { id: "dupGuard", group: "Sales entry", name: "Duplicate check", hint: "Asks before saving a sale that looks like one already entered", on: true },
  { id: "extension", group: "Apps", name: "Chrome sidebar", hint: "The rep sidebar next to the dialer", on: false, paid: "extension" },
  { id: "android", group: "Apps", name: "Android app", hint: "Operations on a phone, with alerts", on: false, paid: "android" }
];
export const FLAG_IDS = FLAGS.map(f => f.id);
export const defaultFlags = () => Object.fromEntries(FLAGS.map(f => [f.id, f.on]));

// What a workspace really gets: staff locks win, then paid add-ons, then the admin's choice, then the default.
export function effectiveFlags(chosen, locks, addons) {
  const out = {}; chosen = chosen || {}; locks = locks || {}; addons = addons || [];
  FLAGS.forEach(f => {
    let v = typeof chosen[f.id] === "boolean" ? chosen[f.id] : f.on;
    if (f.paid && !addons.includes(f.paid)) v = false;
    if (typeof locks[f.id] === "boolean") v = locks[f.id];
    out[f.id] = v;
  });
  FLAGS.forEach(f => { if (f.needs && !out[f.needs]) out[f.id] = false; });
  return out;
}

export const PERMS = [
  { id: "sales_view", group: "Sales", name: "See sales" },
  { id: "sales_add", group: "Sales", name: "Add sales" },
  { id: "sales_edit", group: "Sales", name: "Edit sales" },
  { id: "sales_delete", group: "Sales", name: "Remove sales" },
  { id: "reports_view", group: "Reports", name: "See reports" },
  { id: "reports_export", group: "Reports", name: "Download reports" },
  { id: "incentives_view", group: "Reports", name: "See gifts & incentives" },
  { id: "incentives_edit", group: "Reports", name: "Record and pay incentives" },
  { id: "boards_control", group: "Floor", name: "Control what's on the TVs" },
  { id: "screens_approve", group: "Floor", name: "Approve and remove screens" },
  { id: "games_run", group: "Floor", name: "Run trivia and bingo" },
  { id: "chat_reply", group: "Floor", name: "Read and answer floor chat" },
  { id: "callbacks_edit", group: "Floor", name: "Manage callbacks" },
  { id: "products_edit", group: "Setup", name: "Edit products and targets" },
  { id: "scripts_edit", group: "Setup", name: "Edit scripts and questions" },
  { id: "reps_edit", group: "Setup", name: "Edit reps and their logins" },
  { id: "settings_edit", group: "Setup", name: "Change Operations settings" },
  { id: "billing_view", group: "Account", name: "See billing" }
];
export const PERM_IDS = PERMS.map(p => p.id);
const only = ids => Object.fromEntries(PERM_IDS.map(p => [p, ids.includes(p)]));
export const PRESETS = {
  manager: { name: "Manager", hint: "Runs everything except billing", perms: only(PERM_IDS.filter(p => p !== "billing_view")) },
  supervisor: { name: "Supervisor", hint: "Runs the shift: sales, TVs, games and chat", perms: only(["sales_view", "sales_add", "sales_edit", "reports_view", "incentives_view", "boards_control", "screens_approve", "games_run", "chat_reply", "callbacks_edit"]) },
  host: { name: "Host", hint: "Enters sales and runs the games", perms: only(["sales_view", "sales_add", "boards_control", "games_run"]) },
  viewer: { name: "Viewer", hint: "Can look, can't change anything", perms: only(["sales_view", "reports_view"]) }
};
export const samePerms = (a, b) => PERM_IDS.every(p => !!(a || {})[p] === !!(b || {})[p]);
export const presetOf = perms => Object.keys(PRESETS).find(k => samePerms(PRESETS[k].perms, perms)) || "custom";
export const can = (me, perm) => !!me && (me.role === "admin" || !!(me.perms || {})[perm]);

// Asked once, right after someone names their workspace. "multi" lets them pick more than one.
export const QUESTIONS = [
  { id: "team", q: "What kind of team is it?", a: [["phone", "Phone or inside sales"], ["retail", "Retail or showroom"], ["field", "Field or door to door"], ["other", "Something else"]] },
  { id: "goals", q: "What do you want more of?", multi: true, a: [["volume", "More sales per rep"], ["push", "More of certain products"], ["training", "Better product knowledge"], ["morale", "More energy on the floor"], ["visibility", "Seeing the numbers live"]] },
  { id: "entry", q: "How do sales get reported today?", a: [["message", "A message in a group chat"], ["slack", "A message in Slack"], ["manager", "Reps tell a manager"], ["crm", "They're in our CRM"]] },
  { id: "fun", q: "How much of a game should it be?", a: [["numbers", "Just the numbers"], ["some", "Numbers and recognition"], ["full", "The full game show"]] },
  { id: "prizes", q: "Do you give out prizes?", a: [["none", "Not right now"], ["gifts", "Gifts or perks"], ["cash", "Cash or gift cards"]] },
  { id: "stock", q: "Do you track targets or stock by product?", a: [["yes", "Yes"], ["no", "No"]] },
  { id: "desk", q: "What do reps work from?", a: [["computer", "A computer with Chrome"], ["phone", "A phone or tablet"], ["none", "Neither on the floor"]] },
  { id: "tvs", q: "How many TVs will show Dialboard?", a: [["0", "None yet"], ["1", "One"], ["2-4", "2 to 4"], ["5+", "5 or more"]] },
  { id: "hosts", q: "How many people will enter sales at the same time?", a: [["1", "One"], ["2", "Two"], ["3+", "Three or more"]] }
];

// Turns the answers into a sensible starting setup. Admins can change any of it later.
export function flagsFromAnswers(x) {
  x = x || {}; const f = defaultFlags(), goals = x.goals || [];
  f.celebrations = x.fun !== "numbers"; f.firstTo3 = x.fun !== "numbers";
  f.repSongs = x.fun === "full";
  f.trivia = x.fun === "full" || (x.fun === "some" && goals.includes("training"));
  f.powerups = x.fun === "full";
  f.bingo = x.fun === "full" || (x.fun === "some" && goals.includes("push"));
  f.incentives = x.prizes === "gifts" || x.prizes === "cash";
  f.inventory = x.stock === "yes";
  f.slackPaste = x.entry === "slack";
  f.scripts = x.team === "phone" && x.desk === "computer";
  f.callbacks = x.team === "phone";
  f.chat = x.desk === "computer";
  f.extension = x.desk === "computer"; f.android = x.desk === "phone";   // both still need the paid add-on
  f.dupGuard = true;
  return f;
}
export const seatsFromAnswers = x => ({ "1": 1, "2": 2, "3+": 3 })[(x || {}).hosts] || 1;
