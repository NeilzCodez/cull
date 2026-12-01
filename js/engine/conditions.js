// Each day rolls conditions. Cards read them as tags, so reading the lake matters.

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function rollConditions(modeId) {
  return {
    season: pick(["spring", "summer", "fall", "winter"]),
    wind: Math.random() < 0.45 ? "windy" : "calm",
    clarity: Math.random() < 0.5 ? "clear" : "stained",
    front: Math.random() < 0.2,
    // Tournament rule: some bass days ban live bait.
    artificialOnly: modeId === "bass" && Math.random() < 0.3,
  };
}

export function conditionTags(c, period) {
  const tags = new Set([c.wind, c.clarity]);
  if (c.season === "winter" || (c.season === "spring" && c.front)) tags.add("cold");
  if (c.season === "summer") tags.add("warm");
  if (c.front) tags.add("front");
  if (period === "morning" || period === "evening") tags.add("lowLight");
  return tags;
}

export function describeConditions(c) {
  const parts = [cap(c.season), c.wind === "windy" ? "Windy" : "Calm", c.clarity === "clear" ? "Clear water" : "Stained water"];
  if (c.front) parts.push("Cold front");
  if (c.artificialOnly) parts.push("Artificial only");
  return parts;
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);
