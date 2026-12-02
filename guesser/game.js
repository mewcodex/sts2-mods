export const categories = {
  Ironclad: "铁甲战士", Silent: "静默猎手", Defect: "故障机器人", Regent: "储君",
  Necrobinder: "亡灵契约师", Fool: "愚者", Colorless: "无色", Ancient: "先古", Misc: "衍生",
};
export const colors = {
  Ironclad: "红色", Silent: "绿色", Defect: "蓝色", Regent: "橙色",
  Necrobinder: "粉色", Fool: "黄色", Colorless: "无色", Curse: "诅咒", Quest: "任务",
};
export const types = {Attack: "攻击", Skill: "技能", Power: "能力", Status: "状态", Curse: "诅咒", Quest: "任务"};
export const rarities = {
  Basic: "基础", Common: "普通", Uncommon: "罕见", Rare: "稀有", Ancient: "先古",
  Event: "事件", Token: "衍生", Status: "状态", Curse: "诅咒", Quest: "任务",
};

export function unpack([id, level, name, english, pages, color, type, rarity, energy, stars, keywords, terms, actions]) {
  return {key: id + ":" + level, id, level, name, english, pages, color, type, rarity, energy, stars, keywords, terms, actions};
}

export function answerCandidates(cards) {
  const signatures = new Map();
  for (const card of cards) {
    const signature = JSON.stringify(clues(card, card).map(([value]) => value));
    const matches = signatures.get(signature) || [];
    matches.push(card);
    signatures.set(signature, matches);
  }
  // Every target is uniquely identifiable by the columns in the table.
  return [...signatures.values()].filter((matches) => matches.length === 1).map(([card]) => card);
}

const same = {mark: "✓", kind: "exact", label: "相同"};
const other = {mark: "×", kind: "miss", label: "不同"};
const overlap = {mark: "≈", kind: "partial", label: "部分相同"};

function compareValue(value, target) {
  return value === target ? same : other;
}

export function compareCost(value, target) {
  if (value === target || typeof value !== "number" || typeof target !== "number") return compareValue(value, target);
  return target > value ? {mark: "↑", kind: "miss", label: "答案费用更高"} :
    {mark: "↓", kind: "miss", label: "答案费用更低"};
}

export function compareSet(value, target) {
  const matches = value.filter((item) => target.includes(item)).length;
  if (matches === value.length && matches === target.length) return same;
  return matches ? overlap : other;
}

export function clues(card, answer) {
  return [
    [card.pages.map((page) => categories[page]), compareSet(card.pages, answer.pages)],
    [colors[card.color], compareValue(card.color, answer.color)],
    [displayCost(card.energy), compareCost(card.energy, answer.energy)],
    [displayCost(card.stars), compareCost(card.stars, answer.stars)],
    [types[card.type], compareValue(card.type, answer.type)],
    [rarities[card.rarity], compareValue(card.rarity, answer.rarity)],
    [card.level ? "+" + card.level : "未升级", compareValue(card.level, answer.level)],
    [card.keywords, compareSet(card.keywords, answer.keywords)],
    [card.terms, compareSet(card.terms, answer.terms)],
    [card.actions, compareSet(card.actions, answer.actions)],
  ];
}

function displayCost(cost) {
  return cost === null ? "—" : String(cost);
}

export function normalize(value) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s_'’-]+/g, "");
}

export function indexCardNames(card, readings) {
  const name = normalize(card.name);
  const match = name.match(/\+\d*$/);
  const suffix = match ? match[0] : "";
  const baseName = suffix ? name.slice(0, -suffix.length) : name;
  const syllables = readings[baseName] && readings[baseName].split(" ");
  const idSuffix = card.level > 1 ? "+" + card.level : card.level ? "+" : "";
  card.search = [name, normalize(card.english), normalize(card.id) + idSuffix];
  card.pinyin = syllables && [...[...baseName].map((character, index) => [character, syllables[index]]),
    ...[...suffix].map((character) => [character, character])];
}

function pinyinRank(name, query) {
  if (!name || !/[a-z]/.test(query)) return Infinity;
  const sounds = name.map(([, sound]) => sound);
  const full = sounds.join("");
  const initials = sounds.map((sound) => sound[0]).join("");
  if (full === query || full.replace(/\+\d*$/, "") === query) return 2;
  if (initials === query || initials.replace(/\+\d*$/, "") === query) return 3;

  let best = Infinity;
  let offsets = new Map();
  for (const [index, [character, syllable]] of name.entries()) {
    offsets.set(0, index);
    const next = new Map();
    for (const [offset, start] of offsets) {
      function advance(end) {
        next.set(end, next.has(end) ? Math.min(start, next.get(end)) : start);
      }
      if (query.startsWith(character, offset)) advance(offset + character.length);
      for (let length = 1; length <= syllable.length && query[offset + length - 1] === syllable[length - 1]; length++) {
        advance(offset + length);
      }
    }
    const start = next.get(query.length);
    if (start !== undefined) best = Math.min(best, start === 0 ? (index === name.length - 1 ? 5 : 6) : 7);
    next.delete(query.length);
    offsets = next;
  }
  return best;
}

export function searchCards(cards, value, guessed, count = 24) {
  const query = normalize(value);
  if (!query) return [];
  const phonetic = query.replace(/ü/g, "v").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const matches = Array.from({length: 8}, () => []);
  for (const card of cards) {
    if (guessed.has(card.key)) continue;
    let rank = card.search.reduce((best, label) => {
      const index = label.indexOf(query);
      return Math.min(best, label === query ? 0 : index === 0 ? 1 : index > 0 ? 4 : Infinity);
    }, Infinity);
    if (rank > 1) rank = Math.min(rank, pinyinRank(card.pinyin, phonetic));
    if (rank < Infinity) matches[rank].push(card);
  }
  return [].concat(...matches).slice(0, count);
}
