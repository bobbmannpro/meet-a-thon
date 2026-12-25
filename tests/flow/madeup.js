// Made-up teams and Hy-Tek files for the flow tests. No real swimmers.
const pad = (v, n) => String(v).padEnd(n).slice(0, n), num = (v, n) => String(v).padStart(n);
const TEAMS = {
  SHRK: { name: "Shark Bay", swimmers: [["Lane", "Annabel", "Annie", "03032015"], ["Pool", "Beatrix", "Bea", "04042015"], ["Deck", "Caitlin", "Cai", "05052015"], ["Wave", "Delia", "Dee", "06062015"], ["Reef", "Ella", "", "07072015"], ["Reef", "Emma", "", "07072015"]] },
  RAYS: { name: "Ray Cove", swimmers: [["Tide", "Freya", "", "02022015"], ["Cove", "Greta", "", "08082015"], ["Sand", "Hallie", "", "09092015"], ["Kelp", "Imogen", "Immy", "10102015"]] }
};
// Events: a girls 50 free, a girls 100 free relay and a girls 50 back, ages 11-12.
const EVENTS = [["1", "A", 50], ["2", "E", 100, true], ["3", "B", 50]];
function entriesHy3(code) {
  const t = TEAMS[code], L = ["A102Meet Entries                                  swimmeet test", "B1" + pad("Made-Up Meet", 45) + "01092027", "C1" + pad(code, 5) + t.name];
  const base = code === "SHRK" ? 35 : 36;
  t.swimmers.forEach(([last, first, nick, dob], i) => {
    const id = num(i + 11, 5), sec = (base + i * 0.7).toFixed(2);
    L.push(("D1F" + id + pad(last, 20) + pad(first, 20) + pad(nick, 20)).padEnd(88) + dob + " 11");
    ["1", "3"].forEach((n, k) => L.push(("E1F" + id + pad(last, 5) + "FG" + num(50, 6) + (k ? "B" : "A") + " 11 12").padEnd(38) + pad(n, 4) + num((+sec + k * 5).toFixed(2), 8) + "Y"));
  });
  const legs = [0, 1, 2, 3].map(i => "F" + num(i + 11, 5) + pad(t.swimmers[i][0], 5) + "F" + (i + 1)).join("");
  L.push(("F1" + pad(code, 5) + "A   0" + "FFF" + num(100, 6) + "A 11 12").padEnd(38) + pad("2", 4) + num(code === "SHRK" ? "101.70" : "102.90", 8) + "Y", "F3" + legs);
  return L.join("\r\n") + "\r\n";
}
const meetForEvents = () => ({ meetName: "Made-Up Meet", date: "2027-01-09", pool: "25y", ageUpDate: "2027-01-09", facility: "Test Pool",
  events: EVENTS.map(([n, s, d, relay], i) => ({ eventNum: i + 1, eventLabel: n, gender: "Girls", ageGroup: "11-12", minAge: 11, maxAge: 12, distance: d, stroke: relay ? "Medley Relay" : s === "A" ? "Freestyle" : "Backstroke", relay: !!relay, course: "25y", heats: [] })) });
module.exports = { TEAMS, entriesHy3, meetForEvents };
