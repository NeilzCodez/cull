import { bassMode } from "./bass.js";
import { catfishMode } from "./catfish.js";

// Launch modes first, then the expansion list from the design doc (shown as "coming soon").
export const MODES = [
  bassMode,
  catfishMode,
  { id: "crappie", name: "Crappie", tagline: "Brush piles, light line, a numbers game.", available: false },
  { id: "striper", name: "Striper", tagline: "Chase moving schools on sonar.", available: false },
];
