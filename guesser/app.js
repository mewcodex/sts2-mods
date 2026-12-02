import {clues, dailyAnswer, dailyOrder, dayAt, limit, normalize, pools, searchCards, unpack} from "./game.js?v=1";

const $ = (id) => document.getElementById(id);
const input = $("card-search");
const list = $("suggestions");
const submit = $("submit-guess");
const board = $("board");
const empty = $("empty");
const progress = $("attempt-count");
const live = $("status");
const storageKey = "sts2-guess:v114:";

let mode = "daily";
let cards = [];
let order = [];
let byKey;
let daily;
let practice;
let choices = [];
let selected = null;
let active = -1;

function round() {
  return mode === "daily" ? daily : practice;
}

function isDone(game) {
  return game.guesses.at(-1) === game.answer.key || game.guesses.length >= limit;
}

function readDaily(day) {
  const game = {day, answer: dailyAnswer(order, day.index), guesses: []};
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey + day.date));
    if (saved?.answer !== game.answer.key || !Array.isArray(saved.guesses)) return game;
    for (const key of saved.guesses) {
      if (!byKey.has(key) || game.guesses.includes(key) || isDone(game)) break;
      game.guesses.push(key);
    }
  } catch {
    // Daily play still works if storage is unavailable.
  }
  return game;
}

function rememberDaily() {
  try {
    localStorage.setItem(storageKey + daily.day.date, JSON.stringify({answer: daily.answer.key, guesses: daily.guesses}));
  } catch {
    // Keep the active round in memory.
  }
}

function newPractice() {
  const candidates = order.filter((card) => card.id !== daily.answer.id && card.id !== practice?.answer.id);
  return {answer: candidates[Math.floor(Math.random() * candidates.length)], guesses: []};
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
  list.replaceChildren();
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  submit.disabled = input.disabled || !selected;
}

function updateChoices() {
  if (input.disabled) return;
  choices = searchCards(cards, input.value, new Set(round().guesses));
  active = -1;
  list.replaceChildren();
  for (const [index, card] of choices.entries()) {
    const option = document.createElement("li");
    option.id = "suggestion-" + index;
    option.dataset.index = index;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    const name = document.createElement("span");
    name.textContent = card.name;
    const detail = document.createElement("small");
    detail.textContent = card.english + " · " + pools[card.pool];
    option.append(name, detail);
    list.append(option);
  }
  list.hidden = !choices.length;
  input.setAttribute("aria-expanded", String(!list.hidden));
  input.removeAttribute("aria-activedescendant");
  submit.disabled = !selected && !choices.length;
  live.textContent = !choices.length && input.value.trim() ? "没有新的匹配卡牌。" : "";
}

function highlightChoice(index) {
  if (active >= 0) list.children[active].setAttribute("aria-selected", "false");
  active = index;
  const option = list.children[index];
  option.setAttribute("aria-selected", "true");
  input.setAttribute("aria-activedescendant", option.id);
  option.scrollIntoView({block: "nearest"});
}

function choose(card) {
  selected = card;
  input.value = card.name;
  hideChoices();
  input.focus();
}

function guessingCell(value, signal) {
  const cell = document.createElement("td");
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
  return cell;
}

function addRow(card, answer) {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = card.name;
  const english = document.createElement("small");
  english.textContent = card.english;
  name.append(english);
  row.append(name, ...clues(card, answer).map(([value, signal]) => guessingCell(value, signal)));
  board.append(row);
}

function renderGame(message = "") {
  const game = round();
  const done = isDone(game);
  const won = game.guesses.at(-1) === game.answer.key;
  input.disabled = done;
  $("daily").setAttribute("aria-pressed", String(mode === "daily"));
  $("practice").setAttribute("aria-pressed", String(mode === "practice"));
  $("round-label").textContent = mode === "daily" ? "每日挑战 · " + daily.day.date : "自由练习";
  progress.textContent = game.guesses.length + " / " + limit + " 次";
  if (game.guesses.length) {
    board.replaceChildren();
    for (const key of game.guesses) addRow(byKey.get(key), game.answer);
  } else board.replaceChildren(empty);
  $("result").hidden = !done;
  $("next").hidden = mode !== "practice";
  if (done) {
    $("result-title").textContent = won ? "猜对了" : "本题已结束";
    $("result-name").textContent = game.answer.name + " · " + game.answer.english;
    const art = $("answer-art");
    art.hidden = game.answer.id === "dingy_dagger" && game.answer.level >= 3;
    if (!art.hidden) art.src = "../editor/assets/portraits/" + game.answer.id + ".webp";
    live.textContent = "";
  } else live.textContent = message;
  resetSearch();
}

function changeMode(nextMode) {
  if (!cards.length || mode === nextMode) return;
  refreshDay();
  mode = nextMode;
  if (mode === "practice" && !practice) practice = newPractice();
  renderGame();
}

function refreshDay() {
  if (!daily) return;
  const day = dayAt();
  if (day.date === daily.day.date) return;
  daily = readDaily(day);
  if (mode === "daily") renderGame("新的每日题目已开始。");
}

input.addEventListener("input", () => {
  selected = null;
  updateChoices();
});
input.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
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
list.addEventListener("click", (event) => {
  const item = event.target.closest("[data-index]");
  if (item) choose(choices[Number(item.dataset.index)]);
});
document.addEventListener("click", (event) => {
  if (!event.target.closest("#guess-form") && !list.hidden) hideChoices();
});

$("guess-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (input.disabled) return;
  const previous = round();
  refreshDay();
  if (previous !== round()) return;
  const query = normalize(input.value);
  const exact = choices.filter((card) => card.search.includes(query));
  let guess = selected || choices[active] || (exact.length === 1 ? exact[0] : null);
  if (!guess && choices.length === 1 && !previous.guesses.some((key) => byKey.get(key).search.includes(query))) {
    guess = choices[0];
  }
  if (!guess || previous.guesses.includes(guess.key)) {
    live.textContent = "请从候选牌里选定一个形态。";
    return;
  }
  previous.guesses.push(guess.key);
  if (mode === "daily") rememberDaily();
  renderGame("已提交「" + guess.name + "」。");
  if (isDone(previous)) $("share").focus();
  else input.focus();
});

$("daily").addEventListener("click", () => changeMode("daily"));
$("practice").addEventListener("click", () => changeMode("practice"));
$("next").addEventListener("click", () => {
  practice = newPractice();
  renderGame();
  input.focus();
});
$("answer-art").addEventListener("error", () => { $("answer-art").hidden = true; });
$("share").addEventListener("click", async () => {
  const game = round();
  const won = game.guesses.at(-1) === game.answer.key;
  const lines = game.guesses.map((key) => clues(byKey.get(key), game.answer).map(([, s]) =>
    s.kind === "exact" ? "🟩" : s.kind === "partial" ? "🟨" : "🟥").join(""));
  const date = mode === "daily" ? daily.day.date : "自由练习";
  const url = new URL("./", location.href);
  const text = ["尖塔猜牌 · " + date + " · " + (won ? game.guesses.length : "×") + "/" + limit, ...lines, url.href].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    live.textContent = "战绩已复制，内容不含答案。";
  } catch {
    live.textContent = "浏览器未允许复制战绩。";
  }
});

try {
  const response = await fetch("cards.json?v=1");
  if (!response.ok) throw new Error("Card data unavailable");
  const data = await response.json();
  cards = data.cards.map(unpack).sort((a, b) => a.name.localeCompare(b.name, "zh-CN") || a.level - b.level);
  for (const card of cards) card.search = [card.name, card.english, card.id + (card.level > 1 ? "+" + card.level : card.level ? "+" : "")].map(normalize);
  if (cards.length < 3) throw new Error("Card data incomplete");
  byKey = new Map(cards.map((card) => [card.key, card]));
  order = dailyOrder(cards);
  if (order.length < 3) throw new Error("Not enough distinct answers");
  daily = readDaily(dayAt());
  renderGame();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDay(); });
  setInterval(refreshDay, 30_000);
} catch (error) {
  live.textContent = "原版题库载入失败，请刷新页面重试。";
  console.error(error);
}
