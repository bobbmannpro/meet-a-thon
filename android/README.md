# Swim Meet Studio for Android

A small Android app that opens https://swimmeet.studio full screen and shows up
in the phone's **Open with** and **Share** lists for meet files (.zip, .hy3,
.cl2, .hyv, .ev3, including files picked from inside a zip that have no ending).
It hands the file to the website, which takes it from there (Import & export for
a host, ribbon labels for a parent).

- `app/` the app (plain Java; AndroidX Credential Manager for Google sign-in). Package `studio.swimmeet.app`.
- `testsender/` emulator check only: hands made-up meet files to the app like a Files app does. Never shipped.
- `test/emulator-check.sh` the emulator check, run by `.github/workflows/android-swimmeet.yml`.
- Inside the app the website gets `window.SwimmeetAndroid`: `takeFiles()`, `shareFile(name, mime, base64)`,
  `printHtml(title, html)`, `keepAwake(on)`, `googleSignIn()`, `version()`. Only pages on swimmeet.studio get it.

## Google and Apple sign-in (2026-12-17)

Google refuses its sign-in page inside an app's built-in browser, so **Continue with Google**
uses Android's own account picker (Credential Manager). `googleSignIn()` answers the page with a
`swimmeet-android-signin` event carrying a Google ID token, and the page signs in to Firebase with it.
**Continue with Apple** uses Firebase's normal sign-in window, which the app opens over itself
with a Cancel bar (Back closes it too).

Google in the app works only once Firebase knows the app's signing key (Bobby, once, at a computer):

1. console.firebase.google.com, project **timeathon**, gear, **Project settings**, **General**.
2. **Add app**, Android. Package name `studio.swimmeet.app`, nickname `Swim Meet Studio Android`.
3. Debug signing certificate SHA-1 (the install file that goes straight onto a phone):
   `7B:D2:18:0F:57:7F:28:5B:2B:A7:D4:D4:B8:2A:95:3E:E6:D6:0D:E4`, then **Register app**.
   Skip the google-services.json download and the SDK steps.
4. Once the app is on Google Play: Play Console, the app, **Setup > App signing**, copy the
   **App signing key certificate** SHA-1, then in Firebase open the Android app and **Add fingerprint**.

Until then the button says "Google sign-in isn't switched on for this app yet. Use email for now."

## Password autofill (2026-12-17)

`/.well-known/assetlinks.json` on swimmeet.studio names this app (sideload key SHA-256), and the
app names swimmeet.studio back (`asset_statements` in `strings.xml`), so Google Password Manager
offers logins saved for swimmeet.studio inside the app too. Once the app is on Google Play, add the
Play **App signing key** SHA-256 (Play Console, Setup > App signing) to `sha256_cert_fingerprints`
in that file.

Build: GitHub builds it on every push that touches `android/` or `index.html`; the
results, the install file and screenshots are left on the commit's checks.
Locally: `./gradlew :app:assembleRelease` (needs the Android SDK).

Bump `versionCode` in `app/build.gradle` for every Android change.

## Keys

`sideload.keystore` signs the install file that goes straight onto a phone, so a
newer one updates the app in place. It is only for that; its password is in
`app/build.gradle` on purpose.

## Google Play

The Play bundle (.aab) is built by the same workflow and signed with Bobby's
**upload key** (alias `upload`), which never sits in this repo. Until the key's
secrets exist, the workflow checks the signing path with a throwaway key and keeps nothing.

Store pictures: `store/app-icon-512.png` and `store/feature-graphic-1024x500.png`.

### TODO (needs Bobby, once)

1. GitHub → this repo → Settings → Secrets and variables → Actions → New repository secret:
   `SWIMMEET_UPLOAD_KEYSTORE_PASSWORD`, a new password of 20+ characters from your
   password manager (save it there too).
2. Actions → **Swim Meet Studio upload key (run once)** → Run workflow. When it's done, download
   **swim-meet-studio-upload-key**, then press its trash icon (this repo is public).
3. Keep `swim-meet-studio-upload.jks` somewhere safe. New secret
   `SWIMMEET_UPLOAD_KEYSTORE_BASE64` = the whole text of `SWIMMEET_UPLOAD_KEYSTORE_BASE64.txt`.
4. The next build leaves the signed .aab on the commit's checks (`swim-android: play bundle`).
5. Play Console: create the app (package `studio.swimmeet.app`, free), keep Play App
   Signing on, upload the .aab (internal test optional), then Production.
   The Play account is an Organization account, so no 12-tester closed test is needed.

Bump `versionCode` in `app/build.gradle` before every new Play upload.
