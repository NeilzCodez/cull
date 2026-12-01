# Cull

A roguelike fishing tournament against the clock. Pick a mode, read the lake, race sundown, and cull your livewell down to your best bag before weigh-in.

**Play it:** https://NeilzCodez.github.io/cull/ (works on PC, Mac, iPad and phone browsers)

## Play on iPad like an app
1. Open the link above in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Launch Cull from the new icon. It opens fullscreen, and after the first visit it keeps working with no signal.

## For beta testers
- Pick a mode: **Bass Fishing** (fast and high-rep) or **Catfishing** (slow lunker hunting, then the fight).
- **Read the lake.** Each day rolls conditions like season, wind, water clarity and cold fronts. Some bass days are artificial only, so no live bait.
- **Pick 5 cards** for your tackle box: lures for bass, baits and rigs for catfish. Every card costs clock time to play.
- **At each spot you draw 3.** Each card shows a Read (Strong, Fair, Poor) for this spot and these conditions. Lures can snag and break off. Baits run out.
- **Fight:** press and hold on the water to reel. Watch the tension meter: too much and the line snaps, too little and the fish takes line.
- **Cull:** your livewell holds 5. Keep the big ones, then beat the quota at weigh-in. Every minute late costs a pound, and more than 15 minutes late is a DQ.
- Your progress and best bags are stored in your own browser only.
- The version number on the title screen shows which build you are playing.

## Feedback
Please use **Issues** in this repo: choose **Bug report** or **Idea / feedback**. Screenshots help a lot, and include your device (for example iPad, Safari).

## Status
Early prototype under active development.

## Running it locally (developer only)
Players never need this. Because the game is split into modules, browsers will not run it from a double-clicked file. From the project folder, run:

```
python3 -m http.server
```

Then open http://localhost:8000.

## License
© 2026 Neil Patterson. All rights reserved. You're welcome to play it and share the link. Please don't copy, modify, redistribute or use it commercially without permission. See [LICENSE](LICENSE) for details.
