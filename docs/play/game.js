"use strict";

const game = document.querySelector("#game");
const brandLink = document.querySelector("#brand-link");
const native = new URLSearchParams(window.location.search).has("native");
const libraryButton = document.querySelector("#library-button");
const libraryCount = document.querySelector("#library-count");
const announcement = document.querySelector("#announcement");

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
const MAX_NAME = 24;
const MAX_ENTRY = 80;
const FAVORITES_KEY = "silly-relay.favorites.v1";
const SENTENCE_FORMAT = "name-doing-at-where";
const ONE_WORD = /^(?:[\p{L}\p{N}]\p{M}*)+(?:['’\u2010\u2011-](?:[\p{L}\p{N}]\p{M}*)+)*$/u;
const HAS_LETTER = /\p{L}/u;
const SENTENCE_END = /[.!?…\u061f\u0964\u0965\u3002\uff01\uff0e\uff1f]/u;
const TRAILING_END = /[.!?…\u061f\u0964\u0965\u3002\uff01\uff0e\uff1f]+$/u;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const prompts = [
  { name: "NAME", color: "lime", title: "Who is it?", example: "Timmy", hint: "One word for the name.", symbol: "✦", wordOnly: true },
  { name: "DOING", color: "peach", title: "What are they doing?", example: "pooped during a cartwheel", hint: "One action or sentence. The game adds the place after it.", symbol: "✺" },
  { name: "WHERE", color: "lavender", title: "Where are they?", example: "school", hint: "One word for the place. Leave out “at.”", symbol: "✷", wordOnly: true },
];

function make(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function button(text, className, onClick) {
  const item = make("button", className, text);
  item.type = "button";
  item.addEventListener("click", onClick);
  return item;
}

function clean(value) {
  return value.trim().replace(/\s+/g, " ");
}

function validateEntry(raw, wordOnly) {
  const text = raw.trim();
  if (!text) return { value: "", error: "" };
  if (text.length > MAX_ENTRY) return { value: "", error: `Enter up to ${MAX_ENTRY} characters.` };
  if (wordOnly) {
    const valid = ONE_WORD.test(text) && HAS_LETTER.test(text);
    return valid ? { value: text, error: "" } : { value: "", error: "Enter one word with no spaces." };
  }

  const action = text.replace(TRAILING_END, "").trimEnd();
  // Decimal points and common abbreviations do not start a second sentence.
  const sentenceCheck = action
    .replace(/(\p{N})\.(?=\p{N})/gu, "$1")
    .replace(/\b(?:mr|mrs|ms|mx|dr|prof|jr|sr|st|e\.g|i\.e)\.(?=\s+\S)/giu, "");
  const unquoted = sentenceCheck.replace(/[.!?…]+(?=["”’]+$)/u, "");
  if (!HAS_LETTER.test(action)) return { value: "", error: "Enter an action using words." };
  if (/[\r\n\u2028\u2029]/u.test(action) || SENTENCE_END.test(unquoted)) {
    return { value: "", error: "Enter one action or sentence on one line." };
  }
  return { value: clean(action), error: "" };
}

function readFavorites() {
  try {
    const items = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    if (!Array.isArray(items)) return [];
    return items.filter((item) =>
      item && typeof item.id === "string" && Array.isArray(item.pieces) &&
      item.pieces.length === prompts.length &&
      item.pieces.every((piece) => typeof piece === "string" && piece.length <= MAX_ENTRY)
    );
  } catch {
    return [];
  }
}

function rememberFavorites(next) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  favorites = next;
  libraryCount.textContent = favorites.length;
  return true;
}

let favorites = readFavorites();
let screen = "lobby";
let libraryFrom = "lobby";
let playerRows = Array(MIN_PLAYERS).fill("");
let round = null;
let drawTimer;
let nativeUpdateVersion = "";

function show(kind, content, focusTitle = true) {
  window.clearTimeout(drawTimer);
  screen = kind;
  game.dataset.screen = kind;
  game.textContent = "";
  game.append(content);
  libraryButton.hidden = !["lobby", "reveal"].includes(screen);
  libraryCount.textContent = favorites.length;
  if (focusTitle) {
    const heading = game.querySelector("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  window.scrollTo(0, 0);
}

function say(text) {
  announcement.textContent = text;
}

function stageTabs(current) {
  const tabs = make("ol", "stage-tabs");
  tabs.setAttribute("aria-label", "Round progress");
  prompts.forEach((prompt, index) => {
    const item = make("li", `stage-tab ${prompt.color}${index === current ? " current" : ""}${index < current ? " completed" : ""}`);
    if (index === current) item.setAttribute("aria-current", "step");
    item.append(make("span", "step-dot", index < current ? "✓" : String(index + 1)), make("span", "", prompt.name));
    tabs.append(item);
  });
  return tabs;
}

function promptBadge(prompt) {
  const label = make("p", `prompt-badge ${prompt.color}`);
  const symbol = make("span", "", prompt.symbol);
  symbol.setAttribute("aria-hidden", "true");
  label.append(symbol, document.createTextNode(prompt.name));
  return label;
}

function illustration() {
  const art = make("div", "card-art");
  art.setAttribute("aria-hidden", "true");
  for (const [index, prompt] of prompts.entries()) {
    const card = make("i", `art-card ${prompt.color} art-${index}`);
    card.append(make("b", "", prompt.symbol), make("span", "", prompt.name));
    art.append(card);
  }
  art.append(make("span", "art-spark", "✦"), make("span", "art-dot"));
  return art;
}

function updateNativeLink() {
  const link = game.querySelector("#native-update-link");
  if (link) link.textContent = nativeUpdateVersion ? `Update available · ${nativeUpdateVersion}` : "Check for updates";
}

function showLobby(focusTitle = true, focusInput = -1) {
  const lobby = make("div", "lobby");
  const intro = make("section", "lobby-intro");
  const copy = make("div", "intro-copy");
  const heading = make("h1", "", "Silly Relay");
  const heroAccent = make("span", "hero-accent", "Three secrets. One silly sentence.");
  copy.append(heading, heroAccent, make("p", "intro-text", "Pass the phone, write in secret, then reveal what everyone made."));
  intro.append(copy, illustration());
  lobby.append(intro);

  const panel = make("section", "panel setup-panel");
  const panelHeading = make("div", "panel-heading");
  const panelCopy = make("div", "");
  panelCopy.append(make("h2", "", "Who’s playing?"), make("p", "support", "3–12 players on this device"));
  const namedCount = playerRows.filter((name) => clean(name)).length;
  const count = make("span", "setup-count", namedCount ? `${namedCount} named` : `${playerRows.length} slots`);
  panelHeading.append(panelCopy, count);
  const form = make("form", "setup-form");
  form.autocomplete = "off";
  const list = make("ol", "roster");
  const inputs = [];

  playerRows.forEach((name, index) => {
    const row = make("li", "player-row");
    const field = make("input", "player-name");
    field.type = "text";
    field.maxLength = MAX_NAME;
    field.id = `player-${index + 1}`;
    field.name = `relay-player-${index + 1}`;
    field.placeholder = `Player ${index + 1}`;
    field.setAttribute("aria-label", `Player ${index + 1} name`);
    field.autocomplete = "off";
    field.autocapitalize = "words";
    field.value = name;
    field.addEventListener("input", () => {
      playerRows[index] = field.value;
      const entered = playerRows.filter((rowName) => clean(rowName)).length;
      count.textContent = entered ? `${entered} named` : `${playerRows.length} slots`;
      for (const other of inputs) other.removeAttribute("aria-invalid");
      status.hidden = true;
    });
    inputs.push(field);
    row.append(make("span", "player-index", String(index + 1).padStart(2, "0")), field);
    if (playerRows.length > MIN_PLAYERS) {
      const remove = button("×", "remove-player", () => {
        playerRows.splice(index, 1);
        showLobby(false, Math.min(index, playerRows.length - 1));
      });
      remove.setAttribute("aria-label", `Remove player ${index + 1}`);
      row.append(remove);
    }
    list.append(row);
  });

  const add = button("+ Add player", "button secondary add-button", () => {
    if (playerRows.length >= MAX_PLAYERS) return;
    playerRows.push("");
    showLobby(false, playerRows.length - 1);
  });
  add.disabled = playerRows.length >= MAX_PLAYERS;
  const play = make("button", "button primary", "Start round");
  play.type = "submit";
  const status = make("p", "form-status");
  status.hidden = true;
  status.setAttribute("role", "alert");
  const actions = make("div", "setup-actions");
  actions.append(add, play);
  form.append(list, status, actions);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const players = playerRows.map(clean);
    const named = players.filter(Boolean);
    const seen = new Set();
    let duplicate = -1;
    for (const [index, name] of players.entries()) {
      if (!name) continue;
      const key = name.normalize("NFKC").toLowerCase();
      if (seen.has(key)) {
        duplicate = index;
        break;
      }
      seen.add(key);
    }
    const empty = players.indexOf("");
    if (named.length < MIN_PLAYERS || duplicate !== -1) {
      const invalidIndex = named.length < MIN_PLAYERS ? empty : duplicate;
      status.textContent = named.length < MIN_PLAYERS ? "Enter at least three player names." : "Give each player a different name.";
      status.hidden = false;
      inputs[invalidIndex].setAttribute("aria-invalid", "true");
      inputs[invalidIndex].focus();
      return;
    }
    if (screen === "lobby") startRound(named);
  });

  panel.append(panelHeading, form);
  if (native) {
    const updates = make("a", "native-update-link", "Check for updates");
    updates.id = "native-update-link";
    updates.href = "./check-updates";
    panel.append(updates);
  }
  lobby.append(panel);
  show("lobby", lobby, focusTitle);
  if (native) updateNativeLink();
  if (focusInput >= 0 && inputs[focusInput]) inputs[focusInput].focus();
}

function startRound(players) {
  round = { players: [...players], pieces: [], turn: 0, writer: "" };
  drawWriter();
}

function pickPlayer(players) {
  return players[Math.floor(Math.random() * players.length)];
}

function drawWriter() {
  const currentRound = round;
  const prompt = prompts[currentRound.turn];
  currentRound.writer = pickPlayer(currentRound.players);

  if (reduceMotion.matches) {
    showHandoff();
    return;
  }

  const scene = make("div", "round-scene");
  scene.append(stageTabs(currentRound.turn));
  const header = make("div", "stage-header");
  header.append(promptBadge(prompt), make("h1", "", "Drawing a writer"));
  scene.append(header);

  const deck = make("div", `draw-deck ${prompt.color}`);
  deck.setAttribute("aria-hidden", "true");
  const activeCard = make("div", "draw-card");
  const nextName = make("strong", "", pickPlayer(currentRound.players));
  activeCard.append(make("span", "draw-symbol", prompt.symbol), nextName);
  deck.append(activeCard);
  scene.append(deck);
  show("draw", scene);
  const start = performance.now();
  let shown = nextName.textContent;

  function cycle() {
    if (round !== currentRound || screen !== "draw") return;
    const elapsed = performance.now() - start;
    if (elapsed >= 1000 || reduceMotion.matches) {
      showHandoff();
      return;
    }
    shown = pickPlayer(currentRound.players.filter((name) => name !== shown));
    nextName.textContent = shown;
    activeCard.classList.remove("card-pop");
    void activeCard.offsetWidth;
    activeCard.classList.add("card-pop");
    drawTimer = window.setTimeout(cycle, elapsed < 530 ? 95 : 155);
  }

  drawTimer = window.setTimeout(cycle, 95);
}

function showHandoff() {
  const prompt = prompts[round.turn];
  const name = round.writer;
  const scene = make("div", "round-scene");
  scene.append(stageTabs(round.turn));
  const card = make("section", `turn-card landing-card ${prompt.color}`);
  const symbol = make("span", "turn-symbol", prompt.symbol);
  symbol.setAttribute("aria-hidden", "true");
  const heading = make("h1", "", `Pass to ${name}`);
  card.append(promptBadge(prompt), symbol, heading, make("p", "turn-lead", "Everyone else looks away."));
  const takeTurn = button("I’m ready", "button dark", () => {
    if (screen === "handoff") showWrite();
  });
  card.append(takeTurn);
  scene.append(card);
  show("handoff", scene);
  say(`${name} was drawn for ${prompt.name.toLowerCase()}.`);
}

function showWrite() {
  const prompt = prompts[round.turn];
  const scene = make("div", "round-scene write-scene");
  scene.append(stageTabs(round.turn));
  const panel = make("section", `panel entry-panel ${prompt.color}`);
  const heading = make("h1", "", prompt.title);
  const form = make("form", "entry-form");
  form.autocomplete = "off";
  const field = make("textarea", prompt.wordOnly ? "secret-entry word-only" : "secret-entry");
  field.id = "word-entry";
  field.name = `silly-secret-${round.turn}`;
  field.placeholder = `Try: ${prompt.example}`;
  field.maxLength = MAX_ENTRY;
  field.autocomplete = "off";
  field.autocapitalize = "none";
  field.spellcheck = false;
  field.setAttribute("autocorrect", "off");
  field.setAttribute("enterkeyhint", "done");
  field.setAttribute("aria-label", `Your secret ${prompt.name.toLowerCase()} entry`);
  field.setAttribute("aria-describedby", "entry-hint entry-error");
  field.rows = prompt.wordOnly ? 1 : 2;
  const limit = make("span", "entry-count", `0 / ${MAX_ENTRY}`);
  const controls = make("div", "entry-actions");
  const lock = make("button", "button primary", round.turn === prompts.length - 1 ? "Lock in & reveal" : "Lock in & pass");
  lock.type = "submit";
  lock.disabled = true;
  controls.append(limit, lock);
  const hint = make("p", "support entry-hint", prompt.hint);
  hint.id = "entry-hint";
  const issue = make("p", "entry-error");
  issue.id = "entry-error";
  issue.setAttribute("aria-live", "polite");
  form.append(field, hint, issue, controls);

  function refreshEntry() {
    const entry = validateEntry(field.value, prompt.wordOnly);
    lock.disabled = !entry.value;
    limit.textContent = `${field.value.length} / ${MAX_ENTRY}`;
    issue.textContent = entry.error;
    field.setAttribute("aria-invalid", entry.error ? "true" : "false");
    return entry.value;
  }

  function submitEntry(event) {
    event.preventDefault();
    const entry = refreshEntry();
    if (!entry || screen !== "write") return;
    lock.disabled = true;
    field.value = "";
    field.blur();
    round.pieces.push(entry);
    round.turn += 1;
    if (round.turn === prompts.length) showReveal();
    else drawWriter();
  }

  field.addEventListener("input", refreshEntry);
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      submitEntry(event);
    }
  });
  form.addEventListener("submit", submitEntry);
  const eyebrow = make("div", "entry-header");
  eyebrow.append(promptBadge(prompt), make("span", "private-note", `Private turn for ${round.writer}`));
  panel.append(eyebrow, heading, form);
  scene.append(panel);
  show("write", scene, false);
  field.focus();
}

function joinSentence(pieces, format) {
  if (format === SENTENCE_FORMAT) return `${pieces[0]} ${pieces[1]} at ${pieces[2]}.`;
  const line = pieces.join(" ");
  return /[.!?…]['"”’)]?$/u.test(line) ? line : `${line}.`;
}

function showReveal() {
  const scene = make("section", "panel reveal-panel");
  const kicker = make("p", "reveal-kicker", "The big reveal");
  const sentence = joinSentence(round.pieces, SENTENCE_FORMAT);
  const heading = make("h1", "sentence", sentence);
  const cards = make("ol", "answer-cards");
  prompts.forEach((prompt, index) => {
    const item = make("li", `answer-card ${prompt.color}`);
    item.append(promptBadge(prompt), make("p", "", round.pieces[index]));
    cards.append(item);
  });

  const actions = make("div", "reveal-actions");
  const previousSave = favorites.some((item) => joinSentence(item.pieces, item.format) === sentence);
  const save = button(previousSave ? "★  Saved" : "☆  Save favorite", "button secondary save-button", () => {
    if (screen !== "reveal" || save.disabled) return;
    const item = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
      pieces: [...round.pieces],
      format: SENTENCE_FORMAT,
    };
    if (rememberFavorites([item, ...favorites])) {
      save.textContent = "★  Saved";
      save.disabled = true;
      feedback.textContent = "Saved on this device.";
      say("Sentence saved to favorites.");
    } else {
      feedback.textContent = "This device couldn’t save the sentence.";
    }
  });
  save.disabled = previousSave;
  const another = button("Play again", "button primary", () => startRound(round.players));
  const change = button("Change players", "text-button", () => {
    round = null;
    showLobby();
  });
  const feedback = make("p", "feedback");
  feedback.setAttribute("role", "status");
  actions.append(save, another);
  scene.append(kicker, heading, cards, actions, change, feedback);
  show("reveal", scene);
}

function showFavorites() {
  const scene = make("section", "panel favorites-panel");
  const pageTop = make("div", "favorites-heading");
  const title = make("div", "");
  title.append(make("h1", "", "Favorite sentences"), make("p", "support", "Saved on this device."));
  pageTop.append(title, button("Back", "button secondary", () => libraryFrom === "reveal" && round ? showReveal() : showLobby()));
  scene.append(pageTop);
  if (!favorites.length) {
    const empty = make("div", "empty-state");
    empty.append(make("span", "empty-star", "☆"), make("p", "", "Nothing saved yet."), make("p", "support", "Save a sentence after a round to keep it here."));
    scene.append(empty);
  } else {
    const list = make("ol", "favorite-list");
    for (const item of favorites) {
      const row = make("li", "favorite-item");
      const sentence = joinSentence(item.pieces, item.format);
      row.append(make("p", "", sentence));
      const remove = button("Remove", "text-button remove-favorite", () => {
        if (rememberFavorites(favorites.filter((other) => other.id !== item.id))) {
          showFavorites();
          say("Favorite removed.");
        } else {
          say("Unable to update favorites on this device.");
        }
      });
      remove.setAttribute("aria-label", `Remove “${sentence}”`);
      row.append(remove);
      list.append(row);
    }
    scene.append(list);
  }
  show("favorites", scene);
}

libraryButton.addEventListener("click", () => {
  if (screen === "lobby" || screen === "reveal") {
    libraryFrom = screen;
    showFavorites();
  }
});

if (native) {
  brandLink.removeAttribute("href");
  brandLink.setAttribute("aria-label", "Silly Relay");
}

window.sillyRelayCanShowUpdateDialog = () => screen === "lobby";
window.sillyRelaySetUpdate = (update) => {
  const version = update && update.available && typeof update.version === "string" ? update.version.trim() : "";
  nativeUpdateVersion = version.slice(0, 32);
  if (screen === "lobby") updateNativeLink();
};

window.sillyRelayBack = () => {
  if (screen === "lobby") return false;
  if (screen === "favorites") {
    if (libraryFrom === "reveal" && round) showReveal();
    else showLobby();
    return true;
  }
  if (screen === "reveal") {
    round = null;
    showLobby();
    return true;
  }
  if (screen === "write") {
    const field = document.querySelector("#word-entry");
    if (field) field.value = "";
    showHandoff();
    return true;
  }
  if (screen === "draw") {
    showHandoff();
    return true;
  }

  const existing = document.querySelector("#quit-dialog");
  if (existing) {
    existing.close();
    return true;
  }
  const dialog = make("dialog", "quit-dialog");
  dialog.id = "quit-dialog";
  dialog.setAttribute("aria-labelledby", "quit-heading");
  const heading = make("h2", "", "End this round?");
  heading.id = "quit-heading";
  const controls = make("div", "quit-actions");
  controls.append(
    button("Keep playing", "button secondary", () => dialog.close()),
    button("End round", "button primary", () => {
      dialog.close();
      round = null;
      showLobby();
    }),
  );
  dialog.append(heading, make("p", "support", "Entries from this round will be cleared."), controls);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  return true;
};

window.addEventListener("pagehide", () => {
  const entry = document.querySelector("#word-entry");
  if (entry) {
    entry.value = "";
    entry.dispatchEvent(new Event("input"));
  }
});

showLobby(false);
