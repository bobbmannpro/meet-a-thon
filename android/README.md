# Swim Meet Studio for Android

A small Android app that opens https://swimmeet.studio full screen and shows up
in the phone's **Open with** and **Share** lists for meet files (.zip, .hy3,
.cl2, .hyv, .ev3, including files picked from inside a zip that have no ending).
It hands the file to the website, which takes it from there (Import & export for
a host, ribbon labels for a parent).

- `app/` the app (plain Java, no extra libraries). Package `studio.swimmeet.app`.
- `testsender/` emulator check only: hands made-up meet files to the app like a Files app does. Never shipped.
- `test/emulator-check.sh` the emulator check, run by `.github/workflows/android-swimmeet.yml`.
- Inside the app the website gets `window.SwimmeetAndroid`: `takeFiles()`, `shareFile(name, mime, base64)`,
  `printHtml(title, html)`, `keepAwake(on)`, `version()`. Only pages on swimmeet.studio get it.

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
