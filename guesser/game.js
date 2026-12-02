export const limit = 8;
const dayMs = 86_400_000;
const beijingMs = 8 * 3_600_000;
const originDay = Math.floor(Date.UTC(2026, 11, 2) / dayMs);

export const pools = {
  Ironclad: "铁甲战士", Silent: "静默猎手", Defect: "故障机器人", Regent: "储君",
  Necrobinder: "亡灵契约师", Fool: "愚者", Colorless: "无色", Event: "事件",
  Token: "衍生", Status: "状态", Curse: "诅咒", Quest: "任务",
};
export const types = {Attack: "攻击", Skill: "技能", Power: "能力", Status: "状态", Curse: "诅咒", Quest: "任务"};
export const rarities = {
  Basic: "基础", Common: "普通", Uncommon: "罕见", Rare: "稀有", Ancient: "先古",
  Event: "事件", Token: "衍生", Status: "状态", Curse: "诅咒", Quest: "任务",
};

export function unpack([id, level, name, english, pool, type, rarity, energy, stars, keywords, terms, actions]) {
  return {key: id + ":" + level, id, level, name, english, pool, type, rarity, energy, stars, keywords, terms, actions};
}

export function dayAt(time = Date.now()) {
  const day = Math.floor((time + beijingMs) / dayMs);
  return {date: new Date(day * dayMs).toISOString().slice(0, 10), index: day - originDay};
}

export function dailyOrder(cards) {
  const signatures = new Map();
  for (const card of cards) {
    const signature = JSON.stringify(clues(card, card).map(([value]) => value));
    const matches = signatures.get(signature) || [];
    matches.push(card);
    signatures.set(signature, matches);
  }
  // Every target is uniquely identifiable by the columns in the table.
  const order = [...signatures.values()].filter((matches) => matches.length === 1).map(([card]) => card);
  order.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  let seed = 0x114a7b9a;
  for (let i = order.length - 1; i > 0; i--) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const index = (seed >>> 0) % (i + 1);
    [order[index], order[i]] = [order[i], order[index]];
  }
  return order;
}

export function dailyAnswer(order, index) {
  return order[((index % order.length) + order.length) % order.length];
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
    [pools[card.pool], compareValue(card.pool, answer.pool)],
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

export function searchCards(cards, value, guessed, count = 18) {
  const query = normalize(value);
  if (!query) return [];
  const matches = [[], [], []];
  for (const card of cards) {
    if (guessed.has(card.key)) continue;
    const rank = card.search.reduce((best, label) => {
      const index = label.indexOf(query);
      return Math.min(best, label === query ? 0 : index === 0 ? 1 : index > 0 ? 2 : Infinity);
    }, Infinity);
    if (rank < Infinity) matches[rank].push(card);
  }
  return matches.flat().slice(0, count);
}
