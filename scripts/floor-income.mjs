// Pipe the output of scripts/days.ts --metrics into this script.
// Group by destination, since a crew can bring finds back from several floors.
import { createInterface } from "node:readline";

const floors = new Map();
for await (const line of createInterface({ input: process.stdin })) {
  if (!line.startsWith("Campaign ")) continue;
  const campaign = JSON.parse(line.slice(9));
  for (const trip of campaign.trips) {
    const row = floors.get(trip.target) ?? { trips: 0, coins: 0, sales: 0, gross: 0, missingSales: 0 };
    row.trips++;
    row.coins += trip.coins ?? 0;
    row.sales += trip.sales ?? 0;
    row.gross += trip.value ?? 0;
    if (trip.sales == null) row.missingSales++;
    floors.set(trip.target, row);
  }
}
if (!floors.size) throw Error("No trip metrics. Run days.ts with --campaign --metrics.");
console.log("target,trips,mean_coins,mean_recorded_sales,mean_gross_value,missing_sales");
for (const [target, row] of [...floors].sort(([a], [b]) => a - b)) {
  const mean = (n, count = row.trips) => count ? (n / count).toFixed(2) : "";
  console.log([target, row.trips, mean(row.coins), mean(row.sales, row.trips - row.missingSales),
    mean(row.gross), row.missingSales].join(","));
}
