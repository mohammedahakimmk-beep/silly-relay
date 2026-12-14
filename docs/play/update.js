"use strict";

(() => {
  if (new URLSearchParams(window.location.search).get("native") === "1") return;

  function versionParts(value) {
    if (typeof value !== "string" || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(value)) return null;
    return value.split(".").map(Number);
  }

  const versionTag = document.querySelector('meta[name="silly-relay-version"]');
  const installed = versionParts(versionTag && versionTag.content);
  const game = document.querySelector("#game");
  if (!installed || !game) return;

  const checkInterval = 10 * 60 * 1000;
  const notice = document.createElement("aside");
  notice.className = "web-update-notice";
  notice.setAttribute("aria-label", "Game update");
  notice.hidden = true;

  const status = document.createElement("p");
  const refresh = document.createElement("a");
  refresh.textContent = "Reload game";
  notice.append(status, refresh);
  game.before(notice);

  let available = false;
  let checkedAt = 0;
  let checking = false;

  function refreshNotice() {
    notice.hidden = !available || game.dataset.screen !== "lobby";
  }

  function isNewer(candidate) {
    for (const [index, part] of candidate.entries()) {
      if (part !== installed[index]) return part > installed[index];
    }
    return false;
  }

  async function check(force = false) {
    if (document.hidden || checking || (!force && Date.now() - checkedAt < checkInterval)) return;

    checking = true;
    checkedAt = Date.now();
    try {
      const response = await fetch(new URL("./version.json", window.location.href), { cache: "no-store" });
      if (!response.ok) return;
      const { version } = await response.json();
      const candidate = versionParts(version);
      if (!candidate) return;

      available = isNewer(candidate);
      if (available) {
        const nextPage = new URL(window.location.href);
        nextPage.searchParams.set("v", version);
        refresh.href = nextPage.href;
        status.textContent = `Silly Relay ${version} is available.`;
      }
      refreshNotice();
    } catch {
      // Checking for an update is optional when the game is offline.
    } finally {
      checking = false;
    }
  }

  new MutationObserver(refreshNotice).observe(game, { attributes: true, attributeFilter: ["data-screen"] });
  window.addEventListener("online", () => check(true));
  document.addEventListener("visibilitychange", () => check());
  window.setInterval(check, checkInterval);
  check(true);
})();
