/**
 * The first-delve tutorial (M9.14): short callouts that walk a new player from
 * the mining camp to their first party's debrief. Edit the words here freely.
 *
 * Each step outlines part of the town screen and says what it's for.
 * - `fold`: the panel to open first (it also switches to that panel's tab).
 * - `target`: a CSS selector for what to outline (the first match that's on
 *   screen); without one, the panel itself, and without either, the callout
 *   sits in the middle of the screen.
 * - `until`: the step moves on by itself once this holds (the player does the
 *   thing). Without it the callout has a Next button.
 * - `only` / `unless`: when the step is reached, it's skipped unless / if this
 *   holds (e.g. the camp steps, for a game that skipped the opening).
 *
 * The checks are named here and worked out in src/ui/tutorial/checks.ts.
 * Progress is kept in this browser (never in the save).
 */

export type TutorialCheck =
  /** The guild is still holding the mining camp. */
  | "gateStarted"
  | "camp"
  /** At least three heroes (or everyone at home, if fewer) are on posts. */
  | "posted"
  /** A day has passed since the game began. */
  | "dayPassed"
  /** The camp is held: delving is open. */
  | "campHeld"
  /** Someone on the roster is still a miner, waiting to pick a class. */
  | "minersLeft"
  /** Someone on the roster has a real class (not a miner, not a porter). */
  | "trained"
  /** First heroes sign for nothing (a game that skipped the opening). */
  | "freeHires"
  /** At least three heroes on the roster. */
  | "hasHeroes"
  /** Two or more heroes in the next party. */
  | "partyPicked"
  /** A party has gone down (or come back already). */
  | "sent"
  /** A party has come back and there's a debrief to read. */
  | "back"
  | "settled"
  | "promotionReady"
  | "promotionsDone";

export type TutorialStep = {
  id: string;
  title: string;
  text: string;
  fold?: string;
  /** Switch the Buildings tab before looking for the target. */
  building?: string;
  target?: string;
  moveSalvager?: string;
  offerHall?: boolean;
  until?: TutorialCheck;
  only?: TutorialCheck;
  unless?: TutorialCheck;
  /** What the player still has to do, shown while `until` doesn't hold yet. */
  todo?: string;
};

export const tutorialSteps: TutorialStep[] = [
  {
    id: "welcome",
    title: "Welcome to the guild",
    text: "I kept the mine’s books until we struck a dungeon. Let’s secure the camp, train a party and get them home. Once they go below, we can only watch.",
  },
  {
    id: "camp",
    only: "camp",
    fold: "buildings",
    building: "gate",
    target: "#building-gate button",
    title: "Secure the pit",
    text: "A Pit Gate holds back 3 strength each night. Build it now to free your four miners for gathering. You can also use the barricade and skip this step.",
    until: "gateStarted",
    todo: "Start the Pit Gate for 60 gold.",
  },
  {
    id: "townbar",
    target: ".townbar",
    title: "The town bar",
    text: "The day, your gold, the pit's defence and the materials in store. Open Stores for material counts.",
  },
  {
    id: "posts",
    only: "camp",
    fold: "posts",
    target: "#post-salvage",
    title: "Put the miners to work",
    text: "Salvage brings timber for the Palisade. Work the seam brings gold. Stand down frees a miner for another job.",
    until: "posted",
    todo: "Assign three to Salvage crew, then one to Work the seam.",
  },
  {
    id: "next-day",
    only: "camp",
    target: ".next-day",
    title: "Let a day pass",
    text: "Time only moves when you say so. Overnight, monsters climb out and your posts fight them off.",
    until: "dayPassed",
    todo: "Press Next day.",
  },
  {
    id: "news",
    only: "camp",
    target: ".town-top",
    title: "Read the morning report",
    text: "The bar shows what changed overnight. Compare the strength climbing out with your defence. News links to decisions that need you.",
  },
  {
    id: "build",
    only: "camp",
    fold: "buildings",
    title: "Build the camp up",
    text: "Raise the Palisade for protection, then build the Guild Hall to begin adventuring.",
    until: "campHeld",
    todo: "Build the Guild Hall and the Palisade.",
  },
  {
    id: "camp-held",
    only: "minersLeft",
    fold: "roster",
    target: ".train-box",
    title: "1 of 4 · Train your miners",
    text: "Choose a class on each miner’s card, then press Train and confirm. ★ marks their best fit. I can train all remaining miners for you.",
    until: "trained",
    todo: "Train at least two heroes if available.",
  },
  {
    id: "first-hires",
    only: "freeHires",
    fold: "recruits",
    title: "Your first heroes",
    text: "Choose a class and confirm each free hire.",
    until: "hasHeroes",
    todo: "Hire three heroes.",
  },
  {
    id: "recruits",
    unless: "trained",
    fold: "recruits",
    title: "More heroes",
    text: "Choose a class for a new recruit and confirm to hire them.",
  },
  {
    id: "party",
    fold: "roster",
    target: "#roster-body .hero-card .hero-actions",
    title: "2 of 4 · Pick the party",
    text: "Add two or three heroes. Put a fighter up front and keep ranged heroes behind. You can add another hero before you equip them.",
    until: "partyPicked",
    todo: "Add two fit heroes if available.",
  },
  {
    id: "gear",
    fold: "party",
    target: "#party-kit",
    title: "3 of 4 · Gear up",
    text: "Kit out party uses stores first and shows the cost of any purchases. Once equipped, press Next to review orders. You can also change gear on individual cards.",
  },
  {
    id: "orders",
    fold: "party",
    target: ".party-orders",
    title: "4 of 4 · Give orders",
    text: "Try a delve on floor 1. Retreat tells the party when to come home. The defaults are fine for now.",
  },
  {
    id: "send",
    fold: "party",
    target: "[aria-labelledby='party-heading'] .fold-actions",
    title: "Send them down",
    text: "Check command and who stays to defend the town. An overloaded or doubted leader risks desertion even among heroes with high morale.",
    until: "sent",
    todo: "Press Send them down.",
  },
  {
    id: "away",
    unless: "back",
    fold: "away",
    target: ".next-day",
    title: "Wait for news",
    text: "The party is below. Their trip takes a few days: press Next day until they're back. Down below shows how long they've been gone.",
    until: "back",
    todo: "Press Next day until they're home.",
  },
  {
    id: "debrief",
    fold: "back",
    target: "#debrief-heading",
    title: "The debrief",
    text: "Check the trip report for injuries and XP. Coins are already in the treasury. If there’s loot, you can keep or sell it next.",
  },
  {
    id: "haul",
    fold: "back",
    target: "#settle-haul",
    title: "Settle the haul",
    text: "Keep gear you want and sell spare pieces for gold. Check the total on Done before confirming.",
    until: "settled",
    todo: "Press Done to settle these items.",
  },
  {
    id: "again",
    fold: "party",
    target: "[aria-labelledby='party-heading'] .fold-actions",
    title: "Plan the next trip",
    text: "Repeat floor 1 for loot and XP. Check supplies and fatigue before sending the party. Rest with Next day if needed. I’ll return for your first level-up.",
  },
  {
    id: "watch-xp",
    title: "Waiting for a level",
    text: "Keep adventuring to earn XP.",
    until: "promotionReady",
    todo: "Earn a level.",
  },
  {
    id: "promotion",
    fold: "roster",
    title: "Spend a level",
    text: "Choose a class and complete the upgrade.",
    until: "promotionsDone",
    todo: "Choose a level-up.",
  },
  {
    id: "future",
    fold: "party",
    target: ".party-orders",
    title: "Where next?",
    text: "For future promotions, open Guild → Roster → Review all level-ups. Keep delving for loot or scout the next floor to learn what’s there before committing the party.",
  },
];
