// The field: fictional rival anglers. Any resemblance to real people is coincidental.
//
// style decides which cards they pick and how they fish a spot:
//   grinder: finesse and numbers. power: swings for giants. local: reads conditions best.
//   weekend: random picks, beatable. land: chance of landing a hooked fish.
//   waste: minutes lost at every spot (retying, idling, second-guessing). Pros waste less.

export const STYLES = {
  grinder: { label: "Grinder", land: 0.74, waste: 12, sizeLove: 0.3, readsLake: 0.5 },
  power:   { label: "Power fisher", land: 0.68, waste: 18, sizeLove: 1.6, readsLake: 0.4 },
  local:   { label: "Local legend", land: 0.78, waste: 8, sizeLove: 0.8, readsLake: 1.0 },
  weekend: { label: "Weekend warrior", land: 0.55, waste: 35, sizeLove: 0.6, readsLake: 0 },
  rival:   { label: "Your rival", land: 0.76, waste: 6, sizeLove: 0.9, readsLake: 0.9 },
};

export const ANGLERS = [
  { id: "earl", name: "Steady Earl", style: "grinder" },
  { id: "ricky", name: "Big Ricky", style: "power" },
  { id: "doc", name: "Doc Holloway", style: "local" },
  { id: "june", name: "June Pruitt", style: "grinder" },
  { id: "tank", name: "Tank Mabry", style: "power" },
  { id: "lou", name: "Lou Ferrell", style: "local" },
  { id: "dale", name: "Dale Whitt", style: "weekend" },
  { id: "rusty", name: "Rusty Calhoun", style: "weekend" },
  { id: "marcy", name: "Marcy Tull", style: "grinder" },
  { id: "bo", name: "Bo Sizemore", style: "power" },
  { id: "hank", name: "Hank Deever", style: "weekend" },
  { id: "pete", name: "Pete Ashby", style: "weekend" },
  { id: "carla", name: "Carla Voss", style: "local" },
  { id: "jimbo", name: "Jimbo Rader", style: "weekend" },
  { id: "wes", name: "Wes Tolliver", style: "grinder" },
  { id: "darnell", name: "Darnell Price", style: "power" },
  { id: "skeet", name: "Skeeter Lyle", style: "weekend" },
  { id: "ada", name: "Ada Kincaid", style: "local" },
  { id: "gus", name: "Gus Pennington", style: "weekend" },
  { id: "tom", name: "Tommy Brandt", style: "grinder" },
  { id: "rae", name: "Rae Dillard", style: "power" },
  { id: "cody", name: "Cody Haskins", style: "weekend" },
  { id: "nell", name: "Nell Garrity", style: "local" },
  { id: "vern", name: "Vern Oakes", style: "weekend" },
];

// One rival follows you all season and gets sharper each stage.
export const RIVALS = [
  { id: "rival-cutter", name: "Cutter Vance", style: "rival" },
  { id: "rival-sloane", name: "Sloane Harlan", style: "rival" },
  { id: "rival-boone", name: "Boone Kessler", style: "rival" },
];
