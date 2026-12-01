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

  // Bag weight at weigh-in. Dead fish cost a penalty, like a real tournament.
  bagWeight({ deadFishPenaltyLb = 0.25 } = {}) {
    let total = 0;
    for (const f of this.fish) total += f.weightLb - (f.alive === false ? deadFishPenaltyLb : 0);
    return Math.max(0, Math.round(total * 100) / 100);
  }
}
