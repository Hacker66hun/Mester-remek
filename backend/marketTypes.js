// az ismert piactípusok: nevük, kimeneteleik, és hogy az eredményből hogyan derül ki a nyertes
// így az eredmény rögzítésekor az összes piac automatikusan elszámolható
function matchWinner(home, away) {
  if (home > away) return "home";
  if (home < away) return "away";
  return "draw";
}

export const marketTypes = {
  "1x2": {
    name: "1X2",
    outcomes: [["home", "Hazai győzelem"], ["draw", "Döntetlen"], ["away", "Vendég győzelem"]],
    winner: matchWinner,
  },
  winner: {
    name: "Győztes",
    outcomes: [["home", "Hazai győzelem"], ["away", "Vendég győzelem"]],
    winner: matchWinner,
  },
  over_under_2_5: {
    name: "Gólok száma (2,5)",
    outcomes: [["over", "Több mint 2,5 gól"], ["under", "Kevesebb mint 2,5 gól"]],
    winner: (home, away) => (home + away > 2.5 ? "over" : "under"),
  },
  btts: {
    name: "Mindkét csapat szerez gólt",
    outcomes: [["yes", "Igen"], ["no", "Nem"]],
    winner: (home, away) => (home > 0 && away > 0 ? "yes" : "no"),
  },
};

// ezeket lehet utólag hozzáadni egy mérkőzéshez
export const extraMarketKeys = ["over_under_2_5", "btts"];