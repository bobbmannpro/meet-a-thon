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

## TODO (needs Bobby)

- **Google Play:** Play builds need their own upload key, kept out of this repo.
  Make it once, then add two GitHub secrets (Settings > Secrets and variables > Actions):
  `SWIMMEET_UPLOAD_KEYSTORE_BASE64` and `SWIMMEET_UPLOAD_KEYSTORE_PASSWORD`.
  Then the Play build (.aab) can be added to the workflow. Creating the Play listing
  and uploading wait for his yes.
