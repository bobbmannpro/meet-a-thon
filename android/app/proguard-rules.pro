# The page calls these through window.SwimmeetAndroid.
-keepclassmembers class studio.swimmeet.app.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface

# Credential Manager (Continue with Google) finds its Play services provider by name.
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** {
  *;
}
