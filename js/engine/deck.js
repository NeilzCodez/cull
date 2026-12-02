// The tackle box as a deck. At every new spot the whole box is shuffled and you draw a hand of 3.

export const HAND_SIZE = 3;

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class TackleBox {
  constructor(cardIds, cards) {
    this.cards = cards;
    this.box = [...cardIds];
    this.uses = {}; // bait uses left today
    for (const id of cardIds) if (cards[id].uses) this.uses[id] = cards[id].uses;
  }

  draw(n = HAND_SIZE) {
    return shuffle(this.box).slice(0, n);
  }

  // A snagged lure is gone for the rest of the run.
  lose(id) {
    const i = this.box.indexOf(id);
    if (i >= 0) this.box.splice(i, 1);
  }

  // Use one bait. Returns uses left.
  spend(id) {
    if (this.uses[id] === undefined) return Infinity;
    this.uses[id] = Math.max(0, this.uses[id] - 1);
    return this.uses[id];
  }

  // Add a new card to the box (from a card offer).
  addCard(id) {
    if (!this.box.includes(id)) this.box.push(id);
    if (this.cards[id].uses) this.uses[id] = (this.uses[id] || 0) + this.cards[id].uses;
  }

  // Add bait you caught yourself. Puts the card in the box if it wasn't there.
  addBait(id, n) {
    if (!this.box.includes(id)) this.box.push(id);
    this.uses[id] = (this.uses[id] || 0) + n;
  }

  usesLeft(id) {
    return this.uses[id] === undefined ? Infinity : this.uses[id];
  }
}
