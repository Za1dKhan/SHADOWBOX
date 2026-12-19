// Approximate peak times in the sixth take. Side-only scoring for short
// probes, ambiguous arcs and transitions between instructions.
export const alternating = [
  ["Setup and holds", 0, 30, "", [], [[7,9,"High guard"]]],
  ["Singles", 30, 40, "L L L L L L R R R R R R",
    [31.19,31.58,32.48,32.86,33.72,34.13,35.55,35.93,36.83,37.25,38.1,38.53]],
  ["Doubles", 40, 50, "L L L L R R R R R R",
    [41.54,41.91,42.94,43.33,46.34,46.70,47.74,48.14,49.06,49.61]],
  ["Hooks", 50, 55, "Lh Rh Lh Rh", [51.37,52.37,53.28,54.25]],
  ["Uppercuts", 55, 60, "Lu Ru Lu Ru", [56.31,57.10,58.01,58.92]],
  ["Low shots", 60, 65, "L R L R L R", [61.2,61.74,62.55,63.05,63.89,64.38]],
  ["Feint follow-through", 65, 70, "L R L R", [66.17,66.58,67.92,68.26]],
  ["Guard changes", 70, 90, "", [], [[81,84,"Low guard"],[86.4,87,"Left cover"],[88.3,89,"Right cover"]]],
  ["Overlap, release and edges", 90, 115, "", [], [[111,114,"Still"]]],
  ["Defensive motion", 115, 140, "", [], [[131,134,"High guard"]]],
  ["Fast straights", 140, 145, "Ls Rs Ls Rs", [141.96,142.32,142.95,143.27]],
  ["Reverse", 145, 150, "R L R L R L R L", [145.50,145.76,146.26,146.51,147.54,147.85,148.26,148.46]],
  ["Mixed", 150, 155, "Ls Rh Lu Ls Rh Lu", [151.38,151.88,152.34,153.46,153.85,154.21]],
  ["Counters", 155, 160.5, "R L R L", [156.63,157.67,158.96,160.05]],
  ["Block transitions", 160.5, 165, "L L R", [162.05,162.69,163.9]],
  ["Freestyle", 165, 170, "L R L R L R L R", [166.32,166.59,167.01,167.31,167.84,168.58,169.01,169.41]],
  ["Recovery", 170, 181, "", []],
];
