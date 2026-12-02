// The livewell: the game's core constraint. Each mode sets its own bag size.
// A fish is { species, weightLb, alive }.

export class Livewell {
  constructor(bagSize = 5) {
    this.bagSize = bagSize;
    this.fish = [];
  }

  get full() {
    return this.fish.length >= this.bagSize;
  }

  get smallest() {
    return this.fish.reduce((min, f) => (!min || f.weightLb < min.weightLb ? f : min), null);
  }

  // Offer a new catch. Returns what happened so the UI can show it.
  // keep=false means the player chose to release it.
  offer(fish, keep = true) {
    if (!keep) return { action: "released", fish };
    if (!this.full) {
      this.fish.push(fish);
      return { action: "kept", fish };
    }
    const small = this.smallest;
    if (fish.weightLb <= small.weightLb) return { action: "released", fish, reason: "smaller than your bag" };
    this.fish.splice(this.fish.indexOf(small), 1, fish);
    return { action: "culled", fish, culled: small };
  }

  // Manual culling: put a fish in an open slot, or swap it for the fish at index.
  place(fish) {
    if (this.full) return false;
    this.fish.push(fish);
    return true;
  }

  cullAt(index, fish) {
    const [culled] = this.fish.splice(index, 1, fish);
    return culled;
  }

  // What the angler believes the bag weighs: scale weight if weighed, otherwise the eyeball guess.
  shownWeight(f) {
    return f.weighed ? f.weightLb : f.estLb;
  }

  estimatedBag() {
    const total = this.fish.reduce((sum, f) => sum + this.shownWeight(f), 0);
    return Math.round(total * 100) / 100;
  }

  get allWeighed() {
    return this.fish.every((f) => f.weighed);
  }

  // Bag weight at weigh-in. Dead fish cost a penalty, like a real tournament.
  bagWeight({ deadFishPenaltyLb = 0.25 } = {}) {
    let total = 0;
    for (const f of this.fish) total += f.weightLb - (f.alive === false ? deadFishPenaltyLb : 0);
    return Math.max(0, Math.round(total * 100) / 100);
  }
}
