import { FEATURES, STORAGE_KEY, getToggles, ruleIdFor, seedDefaults } from "./features.js";

// Serializes overlapping syncRules() calls. onInstalled and onStartup (and a
// storage change) can fire close together; without this, two concurrent runs
// both read the same `existing` set and then both try to add the same rule id,
// producing "Rule with id N does not have a unique ID". Chaining each call onto
// the previous one guarantees getDynamicRules/updateDynamicRules run atomically.
let syncRulesChain = Promise.resolve();

function syncRules() {
  syncRulesChain = syncRulesChain.then(doSyncRules, doSyncRules);
  return syncRulesChain;
}

async function doSyncRules() {
  const toggles = await getToggles();
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);

  const addRules = FEATURES.flatMap((feature, i) => {
    if (!feature.rule || !toggles[feature.id]) return [];
    return [{ id: ruleIdFor(i), priority: 1, ...feature.rule }];
  });

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules,
  });
}

// Seed storage with toggle defaults before anything reads it, so content
// scripts can treat storage as the single source of truth. onInstalled also
// fires on extension update, which is how newly shipped toggles get seeded.
async function init() {
  await seedDefaults();
  await syncRules();
}

chrome.runtime.onInstalled.addListener(init);
chrome.runtime.onStartup.addListener(init);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[STORAGE_KEY]) syncRules();
});

// Share the selected configuration between the editor and its matching web
// Player tabs for this browser session. Live and hypothetical values stay in-tab.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!["tulbelt-watch-pin", "tulbelt-watch-get", "tulbelt-watch-clear"].includes(message?.type))
    return;
  const handle = async () => {
    const url = new URL(sender.url);
    const ctx = message.ctx;
    if (
      sender.frameId !== 0 ||
      !/\.(?:tulip\.co|dmgmori-tulip\.com)$/.test(url.hostname) ||
      !ctx ||
      ![ctx.app, ctx.version].every((x) => typeof x === "string" && x.length > 0) ||
      typeof ctx.workspace !== "string" ||
      !(await getToggles())["trigger-dependency-watches"]
    )
      return null;
    const key = "watch:" + JSON.stringify([url.origin, ctx.workspace, ctx.app, ctx.version]);
    if (message.type === "tulbelt-watch-pin") {
      const route = /^(?:\/w\/([^/]+))?\/apps\/([^/]+)\/versions\/([^/]+)/.exec(url.pathname);
      if (
        !route ||
        (route[1] || "") !== ctx.workspace ||
        route[2] !== ctx.app ||
        ![ctx.version, "dev", "development"].includes(route[3]) ||
        !Array.isArray(message.profile?.refs) ||
        !Array.isArray(message.profile?.clauses)
      )
        return false;
      await chrome.storage.session.set({ [key]: message.profile });
      return true;
    }
    if (!/(?:^|\/)player(?:\/|$)/i.test(url.pathname)) return null;
    if (message.type === "tulbelt-watch-clear") {
      await chrome.storage.session.remove(key);
      return true;
    }
    return (await chrome.storage.session.get(key))[key] || null;
  };
  handle().then(reply, () => reply(null));
  return true;
});
