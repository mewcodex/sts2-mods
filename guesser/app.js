import {answerCandidates, categories, clues, indexCardNames, normalize, searchCards, unpack} from "./game.js?v=5";

const $ = (id) => document.getElementById(id);
const input = $("card-search");
const list = $("suggestions");
const submit = $("submit-guess");
const board = $("board");
const empty = $("empty");
const live = $("status");
const mobileRecord = $("mobile-record");
const actionInfo = $("action-info");
const actionHelpButtons = [...document.querySelectorAll(".action-help")];
const clueNames = Array.from(document.querySelectorAll("thead th"), (heading) => heading.textContent).slice(1);
const compactTouch = matchMedia("(max-width: 44rem) and (orientation: portrait) and (pointer: coarse)");
let cards = [];
let answers = [];
let byKey;
let game;
let choices = [];
let selected = null;
let active = -1;
let composition = null;
let actionInfoTrigger = null;
let actionInfoPinned = false;
let actionInfoCloseTimer;

function closeActionInfo() {
  clearTimeout(actionInfoCloseTimer);
  actionInfoTrigger?.setAttribute("aria-expanded", "false");
  actionInfoTrigger = null;
  actionInfoPinned = false;
  actionInfo.hidden = true;
}

function positionActionInfo() {
  if (!actionInfoTrigger) return;
  const anchor = actionInfoTrigger.getBoundingClientRect();
  const scroller = actionInfoTrigger.closest(".table-scroll")?.getBoundingClientRect();
  const viewport = document.documentElement;
  if (!anchor.width || anchor.bottom < 0 || anchor.top > viewport.clientHeight ||
      (scroller && (anchor.right <= scroller.left || anchor.left >= scroller.right))) {
    closeActionInfo();
    return;
  }
  const gap = 6;
  const {width, height} = actionInfo.getBoundingClientRect();
  const left = Math.min(Math.max(8, anchor.right - width), viewport.clientWidth - width - 8);
  const top = anchor.bottom + gap + height <= viewport.clientHeight - 8 ? anchor.bottom + gap : anchor.top - height - gap;
  actionInfo.style.left = left + "px";
  actionInfo.style.top = Math.max(8, top) + "px";
}

function openActionInfo(button, pinned) {
  clearTimeout(actionInfoCloseTimer);
  actionInfoTrigger?.setAttribute("aria-expanded", "false");
  actionInfoTrigger = button;
  actionInfoPinned = pinned;
  button.setAttribute("aria-expanded", "true");
  actionInfo.hidden = false;
  positionActionInfo();
}

function scheduleActionInfoClose() {
  clearTimeout(actionInfoCloseTimer);
  if (!actionInfoPinned) actionInfoCloseTimer = setTimeout(closeActionInfo, 150);
}

for (const button of actionHelpButtons) {
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse" && !button.disabled && !actionInfoPinned) openActionInfo(button, false);
  });
  button.addEventListener("pointerleave", scheduleActionInfoClose);
  button.addEventListener("click", () => {
    if (actionInfoTrigger === button && actionInfoPinned) closeActionInfo();
    else openActionInfo(button, true);
  });
}

actionInfo.addEventListener("pointerenter", () => clearTimeout(actionInfoCloseTimer));
actionInfo.addEventListener("pointerleave", scheduleActionInfoClose);
document.addEventListener("pointerdown", (event) => {
  if (actionInfoTrigger && !actionInfo.contains(event.target) && !actionInfoTrigger.contains(event.target)) closeActionInfo();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && actionInfoTrigger) closeActionInfo();
});
window.addEventListener("resize", positionActionInfo);
window.addEventListener("scroll", positionActionInfo, true);

function populateActionInfo() {
  const labels = [...new Set(cards.flatMap((card) => card.actions))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  $("action-info-list").replaceChildren(...labels.map((label) => {
    const item = document.createElement("li");
    item.textContent = label;
    return item;
  }));
  for (const button of actionHelpButtons) button.disabled = false;
}

function startGame() {
  const candidates = answers.filter((card) => !game || card.id !== game.answer.id);
  game = {answer: candidates[Math.floor(Math.random() * candidates.length)], guesses: []};
  renderGame();
}

function resetSearch() {
  input.value = "";
  selected = null;
  hideChoices();
}

function hideChoices() {
  choices = [];
  active = -1;
  list.hidden = true;
  list.textContent = "";
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  syncSubmit(composition ? composition.query : input.value);
}

function syncSubmit(query) {
  submit.disabled = input.disabled || (!selected && !query.trim());
}

function updateChoices(query = input.value) {
  if (input.disabled) return;
  choices = searchCards(cards, query, new Set(game.guesses));
  active = -1;
  list.textContent = "";
  for (const [index, card] of choices.entries()) {
    const item = document.createElement("li");
    item.setAttribute("role", "presentation");
    const option = document.createElement("button");
    option.type = "button";
    option.tabIndex = -1;
    option.id = "suggestion-" + index;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    const name = document.createElement("span");
    name.textContent = card.name;
    const detail = document.createElement("small");
    detail.textContent = card.english + " · " + card.pages.map((page) => categories[page]).join(" / ");
    option.append(name, detail);
    option.addEventListener("click", () => choose(card));
    item.append(option);
    list.append(item);
  }
  list.hidden = !choices.length;
  input.setAttribute("aria-expanded", String(!list.hidden));
  input.removeAttribute("aria-activedescendant");
  syncSubmit(query);
  live.textContent = !choices.length && query.trim() ? "没有新的匹配卡牌。" : "";
}

function highlightChoice(index) {
  if (active >= 0) list.children[active].firstElementChild.setAttribute("aria-selected", "false");
  active = index;
  const option = list.children[index].firstElementChild;
  option.setAttribute("aria-selected", "true");
  input.setAttribute("aria-activedescendant", option.id);
  option.scrollIntoView({block: "nearest"});
}

function choose(card) {
  if (composition) {
    composition = null;
    input.blur();
  }
  selected = card;
  input.value = card.name;
  hideChoices();
  (compactTouch.matches ? submit : input).focus();
}

function fillClue(cell, value, signal) {
  cell.className = signal.kind;
  if (Array.isArray(value) && value.length) {
    cell.append(...value.map((label) => {
      const tag = document.createElement("span");
      tag.className = "cell-tag";
      tag.textContent = label;
      return tag;
    }));
  } else {
    cell.textContent = Array.isArray(value) ? "无" : value;
  }
  const mark = document.createElement("span");
  mark.className = "cell-mark";
  mark.textContent = signal.mark;
  mark.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.className = "sr-only";
  label.textContent = "（" + signal.label + "）";
  cell.append(mark, label);
}

function addRow(card, answer) {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = card.name;
  const english = document.createElement("small");
  english.textContent = card.english;
  name.append(english);
  row.append(name);
  const mobileCard = document.createElement("li");
  const title = document.createElement("h3");
  title.textContent = card.name;
  const grid = document.createElement("dl");
  grid.className = "mobile-clues";
  for (const [column, [value, signal]] of clues(card, answer).entries()) {
    fillClue(row.insertCell(), value, signal);
    const tile = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = clueNames[column];
    fillClue(detail, value, signal);
    tile.className = signal.kind;
    tile.append(term, detail);
    grid.append(tile);
  }
  mobileCard.append(title, grid);
  board.append(row);
  mobileRecord.append(mobileCard);
}

function renderGame() {
  const won = game.guesses[game.guesses.length - 1] === game.answer.key;
  input.disabled = won;
  $("guess-form").hidden = won;
  mobileRecord.textContent = "";
  board.textContent = "";
  if (game.guesses.length) {
    for (const key of game.guesses) addRow(byKey.get(key), game.answer);
  } else board.append(empty);
  $("mobile-empty").hidden = game.guesses.length > 0;
  mobileRecord.hidden = game.guesses.length === 0;
  $("result").hidden = !won;
  if (won) {
    $("result-title").textContent = "猜对了";
    $("result-name").textContent = game.answer.name + " · " + game.answer.english;
    const art = $("answer-art");
    art.hidden = game.answer.id === "dingy_dagger" && game.answer.level >= 3;
    if (!art.hidden) art.src = "../editor/assets/portraits/" + game.answer.id + ".webp";
  }
  live.textContent = "";
  resetSearch();
}

input.addEventListener("input", () => {
  selected = null;
  if (composition) return;
  updateChoices();
});
input.addEventListener("compositionstart", () => {
  composition = {before: input.value.slice(0, input.selectionStart), after: input.value.slice(input.selectionEnd), query: input.value};
});
input.addEventListener("compositionupdate", (event) => {
  if (!composition) return;
  selected = null;
  composition.query = composition.before + event.data + composition.after;
  updateChoices(composition.query);
});
input.addEventListener("compositionend", () => {
  if (!composition) return;
  composition = null;
  updateChoices();
});
input.addEventListener("keydown", (event) => {
  if (event.isComposing || composition || event.keyCode === 229) return;
  if (event.key === "Escape" || event.key === "Tab") {
    hideChoices();
    return;
  }
  if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
  if (!choices.length && !selected) updateChoices();
  if (!choices.length) return;
  event.preventDefault();
  const step = event.key === "ArrowDown" ? 1 : -1;
  const index = active === -1 && step < 0 ? choices.length - 1 : (active + step + choices.length) % choices.length;
  highlightChoice(index);
});
list.addEventListener("mousedown", (event) => event.preventDefault());
for (const control of [list, submit]) {
  control.addEventListener("pointerdown", (event) => {
    if (composition) event.preventDefault();
  });
}
submit.addEventListener("mousedown", (event) => {
  if (composition) event.preventDefault();
});
document.addEventListener("click", (event) => {
  if (!event.target.closest("#guess-form") && !list.hidden) hideChoices();
});

function submitGuess(value) {
  if (input.disabled) return;
  const query = normalize(value);
  const options = searchCards(cards, value, new Set(game.guesses));
  const exact = options.filter((card) => card.search.includes(query));
  let guess = selected || choices[active] || (exact.length === 1 ? exact[0] : null);
  if (!guess && options.length === 1 && !game.guesses.some((key) => byKey.get(key).search.includes(query))) {
    guess = options[0];
  }
  if (!guess || game.guesses.includes(guess.key)) {
    updateChoices(value);
    if (choices.length) live.textContent = "点选一张候选牌，再提交猜测。";
    return;
  }
  if (composition) {
    composition = null;
    input.blur();
  }
  game.guesses.push(guess.key);
  renderGame();
  if (guess.key === game.answer.key) $("next").focus();
  else if (compactTouch.matches) input.blur();
  else input.focus();
}

submit.addEventListener("click", (event) => {
  if (!composition || event.detail === 0) return;
  event.preventDefault();
  submitGuess(composition.query);
});
$("guess-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!composition) submitGuess(input.value);
});

$("next").addEventListener("click", () => {
  startGame();
  if (!compactTouch.matches) input.focus();
});
$("answer-art").addEventListener("error", () => { $("answer-art").hidden = true; });
$("share").addEventListener("click", async () => {
  const lines = game.guesses.map((key) => clues(byKey.get(key), game.answer).map(([, s]) =>
    s.kind === "exact" ? "🟩" : s.kind === "partial" ? "🟨" : "🟥").join(""));
  const url = new URL("./", location.href);
  const text = ["尖塔猜牌", ...lines, url.href].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    live.textContent = "战绩已复制，内容不含答案。";
  } catch {
    live.textContent = "浏览器未允许复制战绩。";
  }
});

async function loadGame() {
  try {
    const pinyinRequest = fetch("pinyin.json?v=1").then((result) => result.ok ? result.json() : {}).catch(() => ({}));
    const response = await fetch("cards.json?v=4");
    if (!response.ok) throw new Error("Card data unavailable");
    const data = await response.json();
    cards = data.cards.map(unpack).sort((a, b) => a.name.localeCompare(b.name, "zh-CN") || a.level - b.level);
    for (const card of cards) indexCardNames(card, {});
    if (cards.length < 3) throw new Error("Card data incomplete");
    populateActionInfo();
    byKey = new Map(cards.map((card) => [card.key, card]));
    answers = answerCandidates(cards);
    if (answers.length < 3) throw new Error("Not enough distinct answers");
    startGame();
    const readings = await pinyinRequest;
    for (const card of cards) indexCardNames(card, readings);
    if (!selected && input.value) updateChoices(composition ? composition.query : input.value);
  } catch (error) {
    live.textContent = "原版题库载入失败，请刷新页面重试。";
    console.error(error);
  }
}

loadGame();
