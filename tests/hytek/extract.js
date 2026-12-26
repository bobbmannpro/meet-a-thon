// Pull named top-level declarations out of index.html so the Hy-Tek parsers
// can run in Node without the React app around them.
const fs = require("fs");
const NAMES = [
 "asList","isRelayEv","swimEvHasSwimmers","swimEntriesForEvent","swimEntriesOwn","swimStartEnd","swimNextUp","swimHeatLive","swimHeatDone","formatSwimTime","parseSeedTime","genderLabel",
 "ageGroupLabel","strokeLabel","courseLabel","parseHy3","HY_STROKES","hyAgeLabel","ageRangeOf","evLabel","parseHyv","buildHyv","SWIM_TEMPLATES","templateMeet",
 "csvCells","parseSwimCsv","SDIF_STROKES","SDIF_COURSE","normName","swimAgeOn","ageToday","bestsOf","addSwimsToAthletes","parseSdifResults","SDIF_AGE",
 "sdifLabelRows","hy3LabelRows","HY3_STROKES","hy3Voided","parseHytekHy3","addAthletesToLibrary","sameTeam","newId","autoSeedHeats","autoSeedEvent","cutHundredth",
 "tiePlace","tiePoints","computeTeamScores","meetSwims","resultEvents","escHtml","evAgeRange","sdifAgeCode","legSlots","getLaneOrder","meetAgeDate","syncEventEntries",
 "laneSwum","swimEventStarted","swimLinkLanes","swimKeepScratches","swimLiftEntries","swimSeedMeet","swimDropEvent","swimNextEventNum","swimRelayLetter",
 "applyRosterChanges","combineSwimEvents","splitSwimEvent","swimMeetToSave","officialTime","swimSetWatch","normSavedMeets","legsLine","seededEvents","teamAssignments",
 "heatSheetHtml","psychSheetHtml","laneSheetsHtml","teamListHtml","evTitle","normLiveSession","swimTeamName","meetResultsCl2","SWIM_HOST_FIELDS","swimDetail",
 "swimDisplayName","swimBuildUsaId","swimRosterFromHy3","swimHostDetails","swimFillBlanks","mergeInviteSubmission","SWIM_ROW_KEYS","swimStableJson","swimCleanRow",
 "swimAthleteDetails","swimRowFromAthlete","swimSameSwimmer","swimSamePerson","swimFillNames","resultKey","eventKey","swimReconcileTeam","swimPushAthleteEdits",
 "SWIM_NICKNAMES","swimTypos","swimDupWhy","swimFindDups","swimSwimsOf","swimDupOrder","swimTimeKey","swimUnionTimes","swimMergeTwo","swimMergeIn","swimUnmerge",
 "swimRelink","swimUnlink","swimNameKey","swimRowOf","swimPairRows","swimDbJson","swimSyncId","swimSwimKey","swimUnionSwims","swimBetterTimes","swimPullMerge","swimInviteEvents",
 "swimSubStale","swimInviteCounts","swimFillOwnTeam","ribbonRows","swimEntryFromAthlete","swimResultIsFor","swimLaneResult","swimApplyLanes","swimFinishedHeats",
 "swimLaneHas","swimRecordMeetTimes","swimUnseededNext","swimPubMeet","swimMeetFromPub","swimQualifies",
 "SWIM_MEET_IDS","swimOpenMeet","swimBlend","swimNextSave","swimMeetSaved","swimBlendMeet",
 "resultsRowsAll","resultsRowsOf","resultsEventsOf","resultsDate","resultsReportHtml","openResultsReport"];
function extract(src, name) {
  const re = new RegExp(`^\\s*(function ${name}\\s*\\(|const ${name}\\s*=)`, "m");
  const m = re.exec(src); if (!m) throw new Error("not found: " + name);
  const start = m.index; const isFn = m[1].startsWith("function");
  let i = start + m[0].length, depth = isFn ? 1 : 0, seen = false;
  if (isFn) { // skip params, then body
    let d = 1; while (d) { const c = src[i++]; if (c === "(") d++; else if (c === ")") d--; }
    while (src[i] !== "{") i++; i++; depth = 1;
    while (depth) { const c = src[i++]; if (c === "{") depth++; else if (c === "}") depth--; }
    return src.slice(start, i);
  }
  for (;; i++) { const c = src[i];
    if ("{[(".includes(c)) { depth++; seen = true; } else if ("}])".includes(c)) depth--;
    else if (c === ";" && depth === 0) return src.slice(start, i + 1); }
}
const src = fs.readFileSync(process.argv[2], "utf8");
fs.writeFileSync(process.argv[3], NAMES.map(n => extract(src, n)).join("\n\n") +
  "\nmodule.exports = {" + NAMES.join(",") + "};\n");
