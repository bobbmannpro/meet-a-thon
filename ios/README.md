# Swim Meet Studio for iPhone and iPad

A native iOS app (Swift, UIKit + WKWebView) that opens https://swimmeet.studio full screen and adds
what a web page can't do on an iPhone:

- **Opens meet files** (.zip, .hy3, .cl2, .sd3, .hyv, .ev3) from the Files app, Mail and the Share
  sheet, and hands them to the site's "Opened from your phone" card (the same bridge the Android app
  uses: the app sets `window.SwimmeetAndroid` and `window.SwimmeetIOS`).
- **Prints** heat sheets, results and labels with the iPhone print screen.
- **Saves exports** through the Share sheet and into Files › On My iPhone › Swim Meet Studio.
- **Keeps the screen on** for lane timers, uses iPhone haptics for the lane STOP tap.
- Host sign-up asks for a host code instead of showing prices (the site already does this when the
  app bridge is there).

Bundle ID `studio.swimmeet.app`, iOS 16 and up, iPhone and iPad.

## How it's built

There's no Mac here, so GitHub's Mac builds it: `.github/workflows/ios-swimmeet.yml`.

- **Every push** touching `ios/` or `index.html`: makes the Xcode project with XcodeGen
  (`project.yml`), checks the App Store build compiles, and runs `test/simulator-check.sh` on a
  virtual iPhone against this commit's `index.html` (opens a zip, a .cl2 and a file with no ending,
  checks share, print, haptics and keep-awake). Results land on the commit's checks.
- **Manual run, "Take App Store screenshots"**: full-size shots on a 6.9-inch iPhone and 13-inch
  iPad (`test/store-shots.sh`), saved as the run's artifact.
- **Manual run, "Send a build to App Store Connect"**: archives, signs with Apple's cloud signing
  and uploads to App Store Connect (shows up in TestFlight). Same route as Zoned In.

Files: `SwimMeetStudio/` (AppDelegate, SceneDelegate, WebViewController, PageScript = the JavaScript
bridge, DebugCheck = test-only hooks, Info.plist with the file types), `project.yml`, `test/`.

## TODO for Bobby (Apple account steps - only you can do these)

1. **Register the app ID.** developer.apple.com › Certificates, IDs & Profiles › Identifiers › +
   › App IDs › App. Description "Swim Meet Studio", Explicit bundle ID `studio.swimmeet.app`.
   No extra capabilities needed.
2. **Make the app in App Store Connect.** appstoreconnect.apple.com › Apps › + › New App. iOS, name
   "Swim Meet Studio", language English (U.S.), bundle ID `studio.swimmeet.app`, SKU
   `swimmeetstudio`, Full Access.
3. **Add 4 secrets to this repo** (github.com/bobbmannpro/meet-a-thon › Settings › Secrets and
   variables › Actions › New repository secret). They're the same 4 Zoned In uses, so you can reuse
   that API key (the .p8 file you downloaded for Zoned In), or make a new one in App Store Connect ›
   Users and Access › Integrations › App Store Connect API (role Admin):
   - `APPLE_TEAM_ID` - your 10-character Team ID (developer.apple.com › Membership)
   - `ASC_KEY_ID` - the key's ID
   - `ASC_ISSUER_ID` - the Issuer ID shown above the keys list
   - `ASC_KEY_P8` - the whole text of the .p8 file
   Never paste these into a chat; type them into GitHub only.
4. **Send the first build:** Actions › "iPhone app (Swim Meet Studio)" › Run workflow › branch with
   the app › tick "Send a build to App Store Connect" › Run. About 10-15 minutes later it shows in
   App Store Connect › TestFlight, and you can install it on your iPhone with the TestFlight app.
5. **Fill in the App Store page** with the text in the store listing notes (name, subtitle,
   description, keywords, support URL, privacy policy URL), upload the screenshots, answer App
   Privacy, age rating (4+) and price (Free).
6. **App Review sign-in:** give Apple a host login that works (App Review Information › Sign-in
   required), so the reviewer can see the host screens.
7. **Submit for review** - only once you've said yes.
