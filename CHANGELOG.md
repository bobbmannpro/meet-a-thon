# Changelog

## 2026-12-25: Slim rows on the race screen

Test copy only, on the branch claude/slim-rows. Not live until Bobby says so. His pick from two drawings: "Build 1".

- On a phone, from START until the next heat comes up, the race screen is one line for the heat, Reset and the clock, then one slim row per lane, then who swims next.
- Six lanes and the next heat fit above the big button at 360 wide, with no scrolling. The places show as each swimmer finishes.
- The logo row, Heats, Scratch, Relays, Combine and the live code step aside while a heat swims. They come back with the next heat.
- FINISH and DQ never move, also when a lane turns red. Tap the red lane's name to type a time or mark no swimmer.
- Tap a time to fix it, as before. The word "fix" is gone from the slim row.
- Computers and tablets look the same as before, except that a red lane keeps its DQ there too.

**Bug hunt on the same copy** ("Do you think we should do another full debug", "Yes, run it")
- A lane phone that died after I'M READY still showed as ready. Now it doesn't.
- With no signal the host's screen kept saying "Waiting for 3 lanes". Now it says "No signal. Tap FINISH here".
- The host's screen could go to sleep during a meet. It stays on now while a heat is up, like the lane phones.
- iPhone: a slow press selected the words on the screen, all in blue, and could lose the tap. Nothing gets selected on the race screen and the lane phone now.
- iPhone: the start sound could be late or silent at the first START, after a phone call, or with the silent switch on. The lane phones' beep could stop after a few heats.
- A spectator who went on to time a lane landed back on the spectator screen after a reload. So did a timer who opened the link again. Both get their lane back. A timer who tapped Leave isn't put back.
- Stop, on the live meet, asks first when lane phones are connected.
- Opening a red lane's time box and closing it again stopped the next heat from coming up by itself.
- The x that removes a swimmer from an event is big enough for a finger.

**Tests:** new flows "slim" (six lanes at 360 and 412), "red" (a thumb on its way to DQ when the lane turns red), "trouble" (no signal, dead phones, two people on a lane, a spare phone for the host), "helper", "sound", "lane", "double" (double taps) and "wander" (random taps). Every flow also runs with finger taps. The race screen, the lane phone and the other screens also run in iPhone Safari, in Apple's iPhone simulator.

## 2026-12-25: the flow of a meet, heat by heat

Live on swimmeet.studio Dec 25, 2026, on Bobby's yes. Asked for: "The flow of the meet doesn't work well. There's a few bugs."

**Taps on a phone (the big ones)**
- START tapped near its right side skipped the heat: the button changed under the finger and the phone gave the tap to "Next heat".
- FINISH opened the "fix" box and the keyboard, and stopped the next heat from coming up by itself.
- A second tap on "Next heat" started the heat after it. START now waits 0.8 seconds when a heat comes up by itself.
- FINISH, the times and the red "no tap yet" lanes keep the same height, so nothing moves under a thumb.

**No heat lost, skipped or swum over**
- "Next heat" while someone is still in the water asks first and names the lanes with no time. It used to stop the clock with no warning. Reset asks too, once a heat is 5 seconds in. So do Load and New meet while a heat swims.
- A heat that was already swum opens with its times, and Next instead of START. START there used to run over the old times, and SCR wiped a time for good. The lane phones stay on the heat that swims next.
- Next goes to the next heat nobody has swum. When a heat was passed over, it says "Back to event 4" at the end instead of finishing the meet without it.
- A meet that isn't live comes back after the page closes in the middle of a heat, with its clock and its finishes. Live meets already did.

**A heat that couldn't end**
- No-show: the red lane has a pencil with "No swimmer" and a box for a stopwatch time.
- A DQ before the finish no longer holds the heat. FINISH still works for that lane until the others are in.
- Everyone scratched: the big button is Next, not START.

**Smaller**
- A new heat opens at the top of the page. "Heats" works again as soon as everyone is in.
- Scratch lists swimmers who were typed in without a team.
- The old extra beep at the start is gone. It played over the start sound, and even with "No sound" picked.
- Spectators' clock stops when the last swimmer is in. Lane phones say "Meet complete" at the end.

**Tests:** three new flows in tests/flow. "taps" uses real finger taps in Chrome, "day" runs a 16-event meet with five lane phones and a spectator, "alone" reloads a heat that isn't live. Made-up swimmers only.

## 2026-12-24: finished gaps, the same swimmer twice, and a full run-through

Live on swimmeet.studio Dec 24, 2026, on Bobby's yes. It went live together with the Dec 22 open gaps and the Dec 17 Spectator rename below.

**New: the same swimmer twice (Swim teams)**
- A team with possible doubles shows a gold "Same swimmer twice?" card. Tap it and the two profiles sit side by side: green = where they match, blue + where only one has it, amber where they differ (tap the right one). Under them is the one swimmer you would end up with.
- "Same swimmer" puts them together and keeps every time from both. "Two swimmers" keeps them apart and never asks again. Undo is right there, and stays on the swimmer's page.
- Nothing is ever put together by itself. Twins, girls and boys, birthdays that don't match, and two swimmers with times in the same race are never offered.
- The other name and USA ID are remembered, so the next results file finds the one swimmer. The coach roster and meet entries follow.
- "In here twice?" on a swimmer's page puts any two side by side by hand.

**Hosts**
- Seeding again, a late entry or a corrected seed time never clears a time that was swum, never moves the heat on the blocks, and keeps scratches.
- Deleting an event lets go of its entries, and its number isn't used again.
- A live meet comes back by itself when the page is reloaded or closed in the middle of a heat: the clock, the finishes and the lane phones carry on. Every change is saved right away when the page is left.
- Race page: tap "fix" on a time to clear it or type the right one; FINISH is there for lanes covered by a phone too; the four buttons on top have their word under the picture; coaches' meet-day adds show on the heats list, not only on the home page.
- Relays: "start at the other end" was wrong for a 100 relay in a 25 pool. The timers stand where the race finishes, so it now goes by the whole distance.
- A lane timer's "I'm ready" now goes where the database lets a timer's phone write. The database rules on file turned the old spot away for anyone but the host.
- Best times: a DQ or a corrected time takes the best time back and brings the old one with it.
- Results: ties share a place on relay ribbons, scratched lanes stay out of results and files, a meet with only relay times can be saved for Team Manager, age groups in the .cl2 are written the way Team Manager reads them.
- The same entries file brought in twice keeps every swimmer's lane. Two swimmers with one name stay two.
- One account on two devices: what one saves shows on the other, a delete stays deleted, and a save made with no signal isn't lost. The same meet can be open on both: an old copy never wipes the times, and changes made on both are both kept.
- A lane button pressed again (or bouncing) never changes a time that is already in.
- With hardly any signal, a reloaded page says "Reconnecting to your live meet…" and keeps trying until the heat is back.
- "Code only" stays set when a meet is opened again, an edit made just before opening another meet is saved, and a meet's swims are never counted twice on a swimmer's page.

**Coaches**
- If the host changes the events, date or name after inviting, the coach's page follows and says so.
- Turning entries in again keeps meet-day adds, relay swimmers and each swimmer's lane. A coach can take everyone out.
- Two swimmers with the same name each have their own scratch and their own details. Editing one roster row no longer drops the other.
- Combined events stay on the coach's list, so nobody drops out when a coach turns in again. A meet-day add for one of two swimmers with the same name goes to the right one.
- Meet day and results show who is on each relay. The coach's Team Manager file has their own swimmers' legal names, birthdays and USA IDs.

**Lane timers and spectators**
- Lane phone: Undo and Put back sit in one fixed spot. A second press or a clicker bounce never changes a time, and a late press never lands in the next heat.
- Spectators see finished heats with places, ties, DQs and corrected times, and can cheer for a relay swimmer by name.

- Small phones (360 wide): the name in the top bar no longer runs under Switch, long emails wrap, the entry buttons fit, and the live panel folds away at START so the lanes have the screen.

**Tests:** 70 new checks in tests/meet, and tests/flow runs a made-up meet through the site in Chrome on every change (host, coach, lane phones, spectator, two devices, hardly any signal) at phone and computer size, with a stand-in for the database. Made-up swimmers only.

## 2026-12-22: open gaps from the Dec 15 test run

Live on swimmeet.studio Dec 24, 2026, with the entry above.

- **Results for Team Manager:** the host can now save the whole meet as a Hy-Tek results file (.cl2): "Results for Team Manager (.cl2)" under the times on the Results tab, and "Team Manager (.cl2)" on the Results card in Import & export. Every team is in it. Relays go out too (an E0 line per relay with an F0 line for each leg, in leg order), for the host's file and for each coach's own team file.
- **Relays in entries files:** a Team Manager entries file (.hy3) now brings in its relays: team, letter, seed time and the four swimmers in order. A leg swimmer who swims no individual events still gets added to the team. All 7 relays in the Drive entries files come in (one has 3 legs in the file itself).
- **Nicknames:** a swimmer brought in as "Ben" from Team Manager and as "Benjamin" from a results file is now one profile. Swimmers match on the USA ID, or the same last name with any of their first names (goes-by, legal, first word of the name), never when birthdays or girl/boy disagree. The .cl2 reader now reads the USA ID and the preferred name (D3 line); the swim keeps its legal name for labels.
- **Whole-meet results print:** already on the Results tab ("Print results") since Dec 15, in both looks, relays with their legs.
- **Fix:** the Who's swimming count no longer counts a relay team (like "FAKE A") as a swimmer.
- **Tests:** 8 new checks in tests/hytek (40 pass). Phone-size run with a made-up meet: events file, then an entries file with a relay; the relay shows in Setup with its 4 legs. No page errors.

## 2026-12-18: phone back button goes back inside the app (app 1.4)

Live on swimmeet.studio Dec 18, 2026. App 1.4 is a new install file.

- **Back button:** in the Swim Meet Studio Android app, the phone's back button now closes an open panel first (tips, how-to video, meet-day changes, ready-made meets, add event, live panel, role picker and the rest), then goes back one page (host tabs, profile and admin, coach pages, invite steps, Create account to Sign in). It only leaves the app from the first page.
- **How:** the page keeps a list of what's open and which pages you came through (`window.swimmeetBack`). The app asks the page first and leaves only when the page says there is nothing to go back to. Tapping a page's own home button clears the list, so back never jumps forward again.
- **Website:** nothing changes for people using swimmeet.studio in a browser.
- **App:** version 1.4 (versionCode 6). The old app on the new page, or the new app on the old page, behaves as before.
- **Tests:** 16 hook checks with React (pages, panels, coach pages, role change with no loop). New emulator checks: back goes from Create account to Sign in, and back from the first page leaves the app.

## 2026-12-18: one team, and a team code you can change

Live on swimmeet.studio Dec 18, 2026.

- **One team:** when a team in Swim teams has the same code or name as the coach's own team, a gold card shows both badges ("Cooper Cyclones is in two places") with a "Join into one team" button. Joining links them: same swimmer twice is kept once, and blanks fill in both ways (USA ID, group and the rest from the roster; swimmers only in Swim teams go onto the roster). Times stay with each swimmer.
- **After joining:** the team sits at the top of Swim teams in green with "★ Your team". Roster edits show in Swim teams, edits in Swim teams go onto the roster, and a swimmer the coach takes off the roster leaves Swim teams unless they have times (then they stay, marked as left).
- **Change team code:** the coach's code card has a round pencil "Change" button. The new page has four letter boxes that turn green when the code is free or red when it's taken, and three cards on what happens: invites stay with you, the old code keeps pointing to you (nobody else can take it), and past meet files keep the old code. "Keep" and "Save" buttons at the bottom.
- **Old codes:** a small "Old code COOP still works" pill sits under the code. A host who types an old code gets the team under its new code. The host's own joined team follows the new code.
- **Not built:** the mockup's "hosts saved your team" count. The app can't see other hosts' team lists without new tracking.
- **Database rules:** no change needed. Old and new codes are written by the team's owner.
- **Tests:** 7 new checks in tests/hytek (32 pass). Phone-size runs of both flows with made-up swimmers, no page errors.

## 2026-12-18: swimmer details like Meet Manager and Team Manager

Live on swimmeet.studio Dec 18, 2026.

- **Roster:** each swimmer is a row with a shape for girl (pink circle) or boy (blue square) and their age inside, their group's colour dot, and a green "USA ID" or red "No USA ID" badge. A search box and group chips (plus "No USA ID") narrow the list. The header counts who still needs a USA ID.
- **Swimmer page:** tap a swimmer for four colour cards that open and close from a round button that stays put: Name (legal first, middle initial, last, goes by), Swimmer (girl or boy, birthday, age worked out), USA Swimming (USA ID with a Build ID button, citizen, active or inactive, meet status), Team (group, subgroup, date started, school year, second club). No family or health fields.
- **Build ID:** makes Team Manager's old-style 14-character ID from the birthday and name (MMDDYY, 3 letters of the legal first name, middle initial or *, 4 letters of the last name).
- **From Team Manager:** a .hy3 import now also reads the legal first name, middle initial, goes-by name, USA ID, school year and citizen, and fills blanks for swimmers already on the roster.
- **Who sees what:** the coach sees everything. When the coach enters a meet, the host gets the name, girl or boy, birthday, USA ID and school year for the meet files. Group, start date, status and second club stay with the coach. Other coaches and parents still see only name, age, team and times.
- **Results file:** the Hy-Tek .cl2 results file now has the legal name with middle initial, the USA ID, and a D3 line with the USA ID and goes-by name.
- **Older rosters:** rows saved with only a name, girl or boy and birthday open with the name split into first and last.
- **Database rules:** no change needed. The coach roster is readable only by its coach, and entries sent to a host have no field checks.
- **Tests:** 8 new checks in tests/hytek (25 pass).

## 2026-12-18: team codes are 4 letters

Live on swimmeet.studio Dec 18, 2026.

- **Coaches pick their code:** when a coach sets up their team, a row of 4 letter boxes fills in from the team name (Cooper Cyclones → COCY, Sharks → SHAR) and they can type their team's own short name instead. A green tick says the code is free; Save stays off until it is.
- **Two teams, same letters:** first come, first served. If another team already has those 4 letters, the boxes turn red, it says which code is taken, and up to 3 free codes show as buttons to tap (other mixes of the name's letters, then the first 3 letters and a number, like COC2). A save that loses a race to another coach says so and asks for another code.
- **Hosts:** Add a team takes the 4-letter code from the coach. The team's badge shows the same 4 letters.
- **Older codes:** a team made with a 5-letter code still shows its code, but hosts can now only type 4 letters.
- **Database rules:** no change needed; the rules never checked the code's length.

## 2026-12-18: step guide and picture how-to (walkthrough mockups 1, 2 and 3)

Live on swimmeet.studio Dec 18, 2026.

- **Host step guide:** on the Meets tab, under Continue, one card shows the meet's next step. A 6-color ring fills as steps finish, and a row of step circles (Events, Invite, Seeding, Print, Race, Results) gets a green tick when each is done. Tap a done circle to see that step again. The big button goes to the right page (Setup step 3, the invite walkthrough, Setup step 5's print buttons, Race, Results).
- **Steps read the meet itself:** events added, invites sent, teams in and heats seeded, a sheet printed (or "No paper this time"), every event swum, and results sent to coaches (or opened, when no coach is in the app). Meet day shows lane timers joined, heats seeded and adds waiting.
- **Show me:** dims the screen and puts a yellow box around the real button, with "Tip 1 of 2", "Got it" and "Stop tips".
- **Coach step guide:** on the coach home, the same card for the next meet: Team, Accept (with Accept / Can't come right on the card), Swimmers (bar of swimmers with events and a "Due in n days" pill), Meet day (red Scratch and blue Ask to add tiles), Results.
- **Step guide switch:** top right of the card, stays in place; off hides the steps and is remembered on the device.
- **How a meet runs:** a picture page with a Host / Coach switch, steps grouped Before the meet, Meet day and After, and Print this page (host and coach side by side). It takes the place of the old how-to video button on the Meets tab; the video is still linked at the bottom. Coaches open it from Your meets.
- New icons: list, shirt, minus, question.

## 2026-12-17: meets run inside the app (mockups 1, 2 and 3)

- **Coach side:** a coach sets up their team once (name, color, swimmers) and gets a 5-letter team code to give hosts. Their home shows each meet as a card: a NEW invite with Accept / Decline, then Enter swimmers (picked from their saved list), Meet day and Results.
- **Saved team list:** hosts add a team by its code (green ring = the coach gets invites right in the app) or by email as before. A host's own team is marked "Your team · no invite needed".
- **Host home:** a ring shows how many teams are in ("1 of 2 teams in"), with entries and heats seeded by themselves. Coach asks to add a swimmer show as a gold card with Add / No.
- **Seeding and adds page:** fastest swimmers in the middle lanes (3, 4, then 2, 5, then 1, 6), slowest or fastest heat first, and day-of adds either open until the start or approved by the host. The choices save with the meet.
- **Meet day for coaches:** lane list for their team, Scratch goes in at once, Ask to add waits for the host (or goes straight in if adds are open). Program, psych sheet, lane sheets and team list to read or print.
- **Results:** hosts press Send results to coaches. Coaches get Whole meet / My team with age, gender and event filters, places and best times, plus PDF, Labels and a Hy-Tek results file (.cl2, checked by a new test that reads it back).
- **Enter times:** scratched lanes show "Scratched · no time needed" with Undo; Enter moves to the next time box.
- **Step lists:** the coach and host steps on Import & export are rewritten for the in-app flow; files are only for other programs.
- **Database rules:** published to the live database Dec 18, 2026 (swimTeams, swimCoaches, swimInviteIndex, swimMeetPub, and the swimInvites block updated), then tested live with made-up records (19 of 19 as designed, all test records deleted). Phone alerts are a switch that waits for a sender service.
- Live on swimmeet.studio Dec 18, 2026.

## 2026-12-17: app sign-in never sits silent (app 1.3)

- **Reported:** in the Android app, tapping a sign-in option did nothing.
- **Google in the app:** a second tap while Android was still working on the first was ignored, so the page waited forever on "Please wait…". Now the app drops the first request and starts again, and the page stops waiting after two minutes with a message. If Google's window closes without signing in, the page now says so instead of going quiet.
- **Apple in the app:** if Apple's window closes without finishing (not by the Cancel bar), the page says "Apple sign-in didn't finish" instead of going quiet. The app now lets Firebase's sign-in helper keep its cookies, which it needs to hand the result back.
- **Android app version 1.3 (versionCode 5).**

## 2026-12-17: password autofill

- **Sign-in boxes:** the email box is labeled as the username and the password box as the current or new password, so Google Password Manager and iCloud Keychain offer to fill and save logins. After a good email sign-in or new account, the browser is told directly, so Chrome offers to save it.
- **Change password:** the box is labeled as a new password with the account's email beside it (hidden), so the saved login gets updated.
- **App and site share logins:** `/.well-known/assetlinks.json` links swimmeet.studio and the Android app (version 1.2), so a login saved on the website shows up in the app.

## 2026-12-17: The Parent role is now called Spectator

- Role picker, sign-in screen, Admin page and the "how to join" text say Spectator instead of Parent. Same role underneath, so existing accounts keep working.

## 2026-12-17: Continue with Google and Apple inside the Android app

- **Android app (version 1.1, versionCode 3):** the sign-in screen now shows Continue with Google and Continue with Apple inside the app too. Google opens the phone's own account picker (no typing a password); Apple opens Apple's sign-in over the app with a Cancel bar.
- **Needs Bobby once:** Google in the app works after the app's signing key is added in Firebase (steps in `android/README.md`). Until then the button says Google sign-in isn't switched on yet.
- **Older app installs and the iPhone app:** unchanged, the two buttons stay hidden there.

## 2026-12-17: Admin page for the owners, on the branch only

- New Admin button in the header (owners only) and a `?admin` link that opens it straight away.
- People tab: everyone who has signed up, who is on right now (green dot), and each person's role (Host / Coach, Lane timer, Parent). Tap a person to change their role; it shows for them the next time they open or refresh the app.
- Paying, Free hosts (turn off, or give someone hosting) and Codes tabs. The old "Host promo codes (owner)" card moved from Profile into Codes.
- Needs before it works live: the database rules in triathlon-timer (people, roleSet, owners reading hostAccess) and the adminUsers function in triathlon-timer/store-billing, both deployed by Bobby.

## 2026-12-17: Host / Coach is the paid role, on the branch only

- **Role picker:** Host is now "Host / Coach" ("I'm running a meet or bringing a team") with a navy PAID tag; Lane timer and Parent have green FREE tags.
- **Host / Coach sign-up page:** new heading "Run your meet or bring your team" and three picture rows (host meets, coach a team, heat sheets and results). The website keeps the $100 / $15 plans and promo code box.
- **Inside the phone apps:** no website prices (Android and iPhone). With STORE_LIVE on, the store's own Subscribe buttons, Restore purchases and "Paid through Google Play / the App Store" show; the server checks each purchase (storeVerify). STORE_LIVE is off.
- **Profile:** a subscription bought in a phone app shows with its renew date and a Manage button in that app.
- **Coach entry links:** once paid hosting is on (BILLING_LIVE or STORE_LIVE), a coach must be signed in with a Host / Coach plan or code to enter swimmers; See plans takes them to sign-up and back to the link after. Off until then, so current links work as before.
- **Fix:** entering a promo code no longer replaces a paid subscription's record.
- Not live: on branch claude/project-thread-7ax5o0, waiting on Bobby's yes.

## 2026-12-16 (night): new hosting prices, on the branch only

- **Host sign-up page:** $100 a year ("like $8.33 a month, saves $80") or $15 a month, in place of $99 and $12. The owner's new-subscriber list says "$100 yearly" or "$15 monthly".
- Subscribe buttons stay off (BILLING_LIVE is still false), so nobody can be charged yet, and nobody was ever charged the old prices.
- Still needed before the buttons go on: the matching $15 monthly and $100 yearly prices in Stripe and in the billing functions (Claude Apps/timeathon-billing, on Bobby's PC).
- Not live: on branch claude/project-thread-7ax5o0, waiting on Bobby's yes.

## 2026-12-16 (night): Continue with Google and Continue with Apple

- **Sign-in screen:** a white "Continue with Google" button and a black "Continue with Apple" button above the email form, on Sign in and Create account. One tap opens Google's or Apple's own window (a full-page redirect if the browser blocks the window).
- **Same accounts as Timeathon:** both sites use one Firebase project, so a Google or Apple account made on either works on both.
- **First time in:** the account gets the name Google or Apple gives, with the role picked on this device (host or parent). If Apple hides the name, a short "Your name" screen asks for it, with "Cancel and sign out".
- **Delete my account:** a Google or Apple account confirms with Google or Apple instead of typing a password.
- **Inside the Android and iPhone apps:** the two buttons stay hidden. Google refuses sign-in inside an app's built-in browser, and an iPhone app that offers Google must also offer Apple's own native button. Email sign-in is unchanged there.
- Live on swimmeet.studio 2026-12-16 (his yes: "Put it live").
- **Before it works on swimmeet.studio:** swimmeet.studio has to be on Firebase Authentication's list of authorized domains (Timeathon's Google and Apple setup already covers the rest).

## 2026-12-16 (late evening): getting ready for Google Play

- **App links:** the sign-up note and the Profile page link to swimmeet.studio/privacy.html instead of Timeathon's.
- **Inside the Android app only:** the host sign-up page shows no prices and no Subscribe buttons, and Profile shows no Manage subscription button; it asks for a host code instead. Google Play allows other ways to pay only through its own programs. The website in a browser is unchanged.
- **Play build:** the Android workflow also builds the Google Play bundle (.aab), signed with the upload key from two repo secrets. Until they exist it checks the signing path with a throwaway key. New run-once workflow "Swim Meet Studio upload key (run once)" makes the key. Store icon and banner in `android/store/`.
- Live on swimmeet.studio 2026-12-16.

## 2026-12-16 (evening): privacy and delete-your-account pages

- **Privacy page** at swimmeet.studio/privacy.html, written for Swim Meet Studio (account, meets and swimmers, live meets, invites, files opened with the Android app, crash reports, kids' information, no ads or analytics).
- **Delete your account page** at swimmeet.studio/delete-account.html: the in-app steps and how to ask by email (Google Play and Apple ask for a web page like this).
- The app's own links still point to the Timeathon privacy page for now.

## 2026-12-16: Android app (Swim Meet Studio) and opening meet files from the phone

- **New Android app** in `android/`: a plain Android app that opens swimmeet.studio full screen, with the stopwatch swimmer icon. Built on GitHub (`.github/workflows/android-swimmeet.yml`), which also tests it in an Android emulator.
- **"Open with" and Share:** Swim Meet Studio now shows up when you open or share a .zip, .hy3, .cl2, .hyv or .ev3 file on Android, including files picked from inside a zip (those often come without their ending, so the first bytes say what they are).
- **Where the file goes:** the app hands the file to swimmeet.studio, which works out what it is (results, entries, events or swimmers).
  - Host: Import & export opens with an "Opened from your phone" card at the top and one button, Import results / entries / events / swimmers. Other choices sit under it, plus "Make ribbon labels instead" for a results file.
  - Parent: a results file opens straight into "Labels from another meet" on the parent page.
  - Lane timer, or a parent with another kind of file: a note at the top with "Open as Host".
  - Not signed in yet: the note says the file is ready and it opens after sign-in. A file Swim Meet Studio can't read gets a note saying so.
- **Inside the app** printouts (heat sheets, results, labels) open the phone's print screen, saved files go to Downloads › Swim Meet Studio and the share sheet, and a lane timer keeps the screen on. None of this changes the website in a browser.
- Live on swimmeet.studio 2026-12-16 (his yes: "Put it live"). Google Play upload still waits for his yes.

## 2026-12-16: Sizing pass, phone and computer

Checked every screen at phone size (360 wide) and computer size (1440 wide). Nothing scrolled sideways; these spots were cut off, wrapped badly or too small, and are fixed:

- **Lane picker:** the 1 to 10 circles ran past the card edge on small phones; they now shrink to fit.
- **Host home:** "Invite walkthrough" wrapped onto two lines; the saved meet name was cut off ("Winter Spl…") and now shows on up to two lines.
- **Invites page:** "Invite email" / "Invite walkthrough" switch fits on one line; the step bars are easier to tap (taller tap area, same look).
- **Setup:** By swimmer / By event / Relays tabs fit; the "Bring in a team's entries" box no longer squeezes its text into a narrow column; Open/Close and GIRL/BOY labels a little bigger.
- **Coach invite page:** meet name on its own line, then day, events and pool, then the due date, instead of the date breaking mid-line; Submit button shows "Submit" big with the swimmer and entry count under it; Add a swimmer / From Team Manager fit; page width matches the rest of the app.
- **Results:** "Meet's over, save to Past Meets" fits on one line.
- **Parent page:** the live clock shrinks to fit narrow phones.
- **Computer:** the top bar (logo, Switch, account) now lines up with the page instead of stretching to the window edges; the install bar matches.
- Live on swimmeet.studio 2026-12-16 (his yes: "Put it live").

## 2026-12-16: Install app button and fresh app icons

- **Install app bar at the top** on first open (role picker, sign-in and the main app): the app icon, a navy "Install app" button and "Not now".
  - Android / Chrome: the button opens the phone's own install prompt (kept from page load in a small script in the head).
  - iPhone / iPad: the button opens three picture steps in place (Share, Add to Home Screen, Add); the same button closes them and nothing on the page moves.
  - Hidden once installed or opened from the home screen; "Not now" hides it for 14 days. Not shown on a coach's invite link page, or in browsers that can't install.
- **App icons:** every icon was already the head-down stopwatch swimmer; the favicon, Apple touch icon, manifest and its icons now carry `?v=20261216` so phones and browsers fetch the new logo instead of an old saved copy. Manifest also lists the 180px icon and a scope.
- Live on swimmeet.studio 2026-12-16 (his yes).

## 2026-12-15 (evening): team invites
- Host page: a new Invite teams card with two buttons, Invite email and Invite walkthrough. Invite email shows everything on one page; Invite walkthrough goes one step at a time (pick teams, due date, send, who's turned in).
- Teams keep their coach's email. Add a team once and invite it to any meet.
- Each invited team gets its own link. Email opens your mail app with the link, the meet and the due date filled in; Link copies it.
- The coach's page (no account): their swimmers are already listed from your team list, with best times as seeds. They tap events on a fixed 6-tile grid (Freestyle, Breaststroke, Backstroke, Butterfly, IM, Relays). A stroke with several events opens a list that floats over the page; a stroke with none is grayed out and says "No events under this tab." They can add swimmers or bring them in from a Team Manager .hy3, then press Submit. Submitting again replaces their entries.
- Turned-in entries go straight into the meet and the meet seeds itself again. The Who's turned in board shows each team as turned in, opened, not opened, or not in after the due date.
- Remind sends a reminder email to each team that isn't in. Finalize locks the entries, seeds once more and opens the printouts. Reopen undoes the lock.
- Needs one new database rule (swimInvites) before it can go live; the rule is written out separately.
- Live on swimmeet.studio 2026-12-16 (his yes; invites need the swimInvites rule in Firebase).

## 2026-12-15 (after going live)
- Tested the live version end to end on a practice meet: 10 heats with 6 lane phones and a parent, both results printouts, labels, and every import and export.
- Fixed: on a phone, the Meet Manager look's column names (Seed Time, Finals Time, Points) ran into each other. They now wrap onto two lines on small screens; the printed page is unchanged.
- Fixed: the note after Export for Meet Manager pointed "below" to Export results; it's above.
- Live on swimmeet.studio.

## 2026-12-15 (late night)
- New logo everywhere: the head-down swimmer inside a stopwatch, as a picture. It's the app icon, the favicon, the home-screen icon and the header logo.
- The loading screen plays the head-down swimmer video (water moving, loops), then the app opens after at least 1.2 seconds.
- Colours now come from the logo: navy for Host and Meets, pool blue for buttons and lane timers, cap red for live and alerts, green for Race and parents, gold for results. Text is a deep navy-black instead of plain black.
- A red-and-white lane rope runs under the header and under the logo on the loading and welcome screens.
- Buttons and cards are rounder (12-14 px corners) with thicker edges, so they're easier to hit on a wet phone.
- Redone in the same look: the role picker (Host, Lane timer, Parent as big picture cards), sign in, the lane timer and parent join screens (one big code box, round lane buttons), Swim teams and each swimmer's page, Past meets, Import & export, Profile, and the save / go live pop-ups.
- Lane timer phone during a meet: a round lane badge with the meet and code on top, event and heat pills, and the swimmer card edged in their team colour. The big READY / STOP button is unchanged.
- Parent screen during a meet: the meet card has a big Cheer button and Leave; the cheered swimmer's row turns gold. Lanes are blue circles with a team dot, and finished heats show gold, silver and bronze place circles.
- Live on swimmeet.studio from 2026-12-15 (late night).

## 2026-12-15 (night)
- Every host screen now has the "pool deck" look of the new race screen: white cards, coloured shapes, a word with every picture.
- The host tabs moved to a bar at the bottom: Meets (blue), Setup (orange), Race (a big green circle) and Results (gold-brown). The tab you're on gets a ring. The race screen's big button now sits just above this bar.
- Meets: a blue Continue card for the meet that's open (with how many events are swum), a big green New meet button, saved meets as cards with a month/day block (green and marked Done once the date has passed), and Load and Delete buttons with words. Swim teams, Past meets and Import & export are three picture tiles. The how-to video and the sample meet link are still there.
- Setup is one page of five step cards instead of one step at a time. Each card shows a green check when it's done. Tap a card to open it; tap the same spot to close it. A big "Next: …" button sits at the bottom ("Go to race" at the end).
- Events: Add event, Seed all, Ready-made and Import are four coloured buttons. Each event has a stroke colour (Free blue, Back teal, Breast orange, Fly purple, IM pink, relays striped). Hold the dotted grip and drag an event to change the running order. Tap an event to open Seed, + Swimmer, Start, Edit and Delete.
- Who's swimming: an import card on top brings in a team's entries file. Teams have a colour dot and a count. Each swimmer row shows the team dot, an age box and a stroke-coloured chip for each event.
- Results: pick an event from stroke-coloured chips that scroll sideways. Places show as circles (gold, silver, bronze, then white), and a DQ is a red row with its reason. A bar at the bottom has Print results, Print labels and Export for Meet Manager. Team scores, Enter times, per-event printing, the results look picker, ribbon label options and Meet's over are still there.
- Live on swimmeet.studio from 2026-12-15 (late night).

## 2026-12-15 (evening)
- Race screen rebuilt for the pool deck. One big button always sits in the same spot at the bottom: ▶ START, then "Waiting for N lanes…" (with a Next heat button beside it), then ✋ Wait and "Next heat in 3". Reset is a small round ↺ by the clock.
- Lane rows are compact: a black lane circle, the name, team and age. Before the start each lane shows ✋ ready (green) or 📱 phone (blue) when live. After the finish it shows the time with a gold, silver or bronze place circle.
- A lane whose phone hasn't tapped 3 seconds after the others turns red with "no tap yet", a FINISH button and a box to type the time from a stopwatch. A typed time is marked "typed".
- While a heat swims, an Up next panel lists the next heat's lanes and names (or the next event's first heat), so you can call them early.
- When the start moves ends (25s to 50s and back), a yellow notice with a pool picture says to start at the other end.
- The live session is a small 📡 pill (code and how many timers are on); tap it to open the panel. The Scratch, Relays and Combine buttons share one row.
- Lane timer phone: before the start the big button is ✋ I'M READY. The timer taps it and holds the phone up, and the host sees the lane go green. It turns into STOP in the same spot when the race starts; a tap in the first 2 seconds is ignored so a late ready-tap can't record a finish.
- Live on swimmeet.studio from 2026-12-15 (late night).

## 2026-12-15 (afternoon)
- Results printout: Results → 📄 Meet results prints the whole meet in one of two looks, picked by tapping its picture: the Meet Manager look (one column, Last, First, seed, finals, points) or the swimmeet.studio look (two columns, a color band for each stroke, gold/silver/bronze place circles, a dot for each team). Events run one after another, each with one final list (no heat-by-heat list). The 🖨 Print Results button under one event uses the same look.
- Race: once every swimmer in the heat has a time, the host clock stops at the last finish and the app moves to the next heat by itself after 3 seconds. A ✋ Wait button holds it there (to mark a DQ or fix a time).
- Race: new start sound choice "No sound - my voice is the start". The clock starts at the START ALL tap, for when the starter says "Go" and taps with it.
- Meet date: an events file from a past meet no longer sets this meet's date or age-up date, so labels and results show this meet's day.
- Live on swimmeet.studio from 2026-12-15 (late night).

## 2026-12-15
- Hy-Tek: setup import no longer makes a fake event from a results file; .hy3 DQ/no-show/scratch swims are left out; relay swimmers keep their labels past the splits line; .cl2 prelim-only times are kept; one label per swim when there's a prelim and a final; .hyv export writes the real age-up date.
- Lane timers: finishes are cut to the hundredth so equal times tie; tap times no longer drift after a phone sleeps; the host re-matches its clock between heats; the clock starts when the start tone is heard (allows for the speaker's delay, including Bluetooth).
- Details and test results: `tests/2026-12-15-fix-log.md`. Side branch only; not live.
- Entries import: a Team Manager zip with both a .hy3 and a .cl2 no longer shows a "…CL2 has no entries" line beside the real result (the .hy3 carries the entries). Side branch only; not live.

## 2026-12-14 (evening)
- Added lane timer tests (`tests/timers/`) and a timer accuracy log. No app changes yet; the log lists 6 problems with proposed fixes.

## 2026-12-14
- Added Hy-Tek file tests (`tests/hytek/`) and a debug log from 14 real Meet Manager results files. No app changes yet; the log lists 10 problems with proposed fixes.
