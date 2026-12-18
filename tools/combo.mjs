// Approximate extension peaks from the standing combo take. Side-only
// groups include short contacts whose punch type is visually ambiguous.
export const combo = [
  ["Left doubles", 40, 45, "L L L L L L", [41.4, 41.8, 42.69, 43.08, 44.11, 44.62]],
  ["Hooks", 50, 55, "Lh Rh Lh Rh", [51.57, 52.35, 53.25, 54.07]],
  ["Scoops", 55, 60.8, "L R L R L R", [56.29, 56.99, 57.72, 58.58, 59.44, 60.33]],
  ["Low alternation", 60.8, 65, "L R L R L R", [61.46, 61.95, 62.69, 63.16, 64.05, 64.49]],
  ["One hand", 85, 90, "", [], [[86.35, 86.85, "Left cover"], [88, 88.4, "Right cover"]]],
  ["Edge return", 100, 110, "", []],
  ["Fast straights", 140, 145, "Ls Ls Rs Ls Rs", [141.24, 141.65, 142.02, 142.56, 142.87]],
  ["Reverse pairs", 145, 150, "Rs Ls Rs Ls Rs Ls Rs Ls",
    [145.74, 146.03, 146.54, 147.02, 148.7, 148.99, 149.39, 149.69]],
  ["Mixed", 150, 155, "Ls Rh Lu", [151.72, 152.19, 152.61]],
  ["Block transitions", 160, 165, "L L L R", [161.51, 162.22, 163, 163.94]],
  ["Freestyle", 165, 169.7, "R L R L R L R L R L R L R L",
    [166.18, 166.53, 166.88, 167.08, 167.23, 167.44, 167.69, 167.88,
     168.13, 168.38, 168.64, 168.8, 169.14, 169.49]],
];
