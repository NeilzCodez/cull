// The tournament clock. Time is the currency: every move and every cast spends minutes.
// Times are minutes after midnight. Default day: 6:00 AM launch, 6:00 PM weigh-in.

export const LATE_PENALTY_LB_PER_MIN = 1;
export const LATE_DQ_MINUTES = 15;

export class Clock {
  constructor({ start = 6 * 60, weighIn = 18 * 60 } = {}) {
    this.start = start;
    this.weighIn = weighIn;
    this.now = start;
  }

  spend(minutes) {
    this.now += Math.max(0, minutes);
    return this.now;
  }

  get remaining() {
    return this.weighIn - this.now;
  }

  get minutesLate() {
    return Math.max(0, this.now - this.weighIn);
  }

  // Tournament rule: lose weight for every minute late, disqualified past the cutoff.
  lateResult() {
    const late = this.minutesLate;
    if (late > LATE_DQ_MINUTES) return { late, penaltyLb: 0, disqualified: true };
    return { late, penaltyLb: late * LATE_PENALTY_LB_PER_MIN, disqualified: false };
  }

  // Rough part of the day, used by the conditions system (morning bite, midday slump, evening bite).
  get period() {
    const h = this.now / 60;
    if (h < 9) return "morning";
    if (h < 15) return "midday";
    return "evening";
  }

  static format(minutes) {
    const h24 = Math.floor(minutes / 60) % 24;
    const m = Math.floor(minutes % 60);
    const h12 = ((h24 + 11) % 12) + 1;
    return `${h12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
  }
}
