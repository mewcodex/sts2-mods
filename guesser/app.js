import {answerCandidates, clues, normalize, pools, searchCards, unpack} from "./game.js?v=2";

const $ = (id) => document.getElementById(id);
const input = $("card-search");
const list = $("suggestions");
const submit = $("submit-guess");
const board = $("board");
const empty = $("empty");
const live = $("status");
const history = $("guess-history");
const clueNames = Array.from(document.querySelectorAll("thead th"), (heading) => heading.textContent).slice(1);
const compactTouch = matchMedia("(max-width: 44rem) and (orientation: portrait) and (pointer: coarse)");
let cards = [];
let answers = [];
let byKey;
let game;
let choices = [];
let selected = null;
let active = -1;

function startGame() {
  const candidates = answers.filter((card) => card.id !== game?.answer.id);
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
  list.replaceChildren();
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  submit.disabled = input.disabled || !selected;
}

function updateChoices() {
  if (input.disabled) return;
  choices = searchCards(cards, input.value, new Set(game.guesses));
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
  for (const [value, signal] of clues(card, answer)) fillClue(row.insertCell(), value, signal);
  board.append(row);
}

function renderMobileClues() {
  const index = history.selectedIndex;
  const guess = byKey.get(game.guesses[index]);
  if (!guess) return;
  $("previous-guess").disabled = index === 0;
  $("next-guess").disabled = index === game.guesses.length - 1;
  $("mobile-clues").replaceChildren(...clues(guess, game.answer).map(([value, signal], column) => {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = clueNames[column];
    fillClue(detail, value, signal);
    item.className = signal.kind;
    item.append(term, detail);
    return item;
  }));
}

function renderGame() {
  const won = game.guesses.at(-1) === game.answer.key;
  input.disabled = won;
  $("guess-form").hidden = won;
  if (game.guesses.length) {
    board.replaceChildren();
    for (const key of game.guesses) addRow(byKey.get(key), game.answer);
  } else board.replaceChildren(empty);
  $("mobile-empty").hidden = game.guesses.length > 0;
  $("mobile-record").hidden = game.guesses.length === 0;
  history.replaceChildren(...game.guesses.map((key) => new Option(byKey.get(key).name)));
  history.selectedIndex = game.guesses.length - 1;
  renderMobileClues();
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
  const query = normalize(input.value);
  const exact = choices.filter((card) => card.search.includes(query));
  let guess = selected || choices[active] || (exact.length === 1 ? exact[0] : null);
  if (!guess && choices.length === 1 && !game.guesses.some((key) => byKey.get(key).search.includes(query))) {
    guess = choices[0];
  }
  if (!guess || game.guesses.includes(guess.key)) {
    live.textContent = "请从候选牌里选定一个形态。";
    return;
  }
  game.guesses.push(guess.key);
  renderGame();
  if (guess.key === game.answer.key) $("next").focus();
  else if (compactTouch.matches) input.blur();
  else input.focus();
});

history.addEventListener("change", renderMobileClues);
for (const [id, direction] of [["previous-guess", -1], ["next-guess", 1]]) {
  $(id).addEventListener("click", () => {
    history.selectedIndex += direction;
    renderMobileClues();
    if ($(id).disabled) history.focus();
  });
}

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

try {
  const response = await fetch("cards.json?v=1");
  if (!response.ok) throw new Error("Card data unavailable");
  const data = await response.json();
  cards = data.cards.map(unpack).sort((a, b) => a.name.localeCompare(b.name, "zh-CN") || a.level - b.level);
  for (const card of cards) card.search = [card.name, card.english, card.id + (card.level > 1 ? "+" + card.level : card.level ? "+" : "")].map(normalize);
  if (cards.length < 3) throw new Error("Card data incomplete");
  byKey = new Map(cards.map((card) => [card.key, card]));
  answers = answerCandidates(cards);
  if (answers.length < 3) throw new Error("Not enough distinct answers");
  startGame();
} catch (error) {
  live.textContent = "原版题库载入失败，请刷新页面重试。";
  console.error(error);
}
