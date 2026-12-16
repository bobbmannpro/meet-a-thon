# The page calls these through window.SwimmeetAndroid.
-keepclassmembers class studio.swimmeet.app.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
