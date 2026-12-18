package studio.swimmeet.app;

// Swim Meet Studio for Android (2026-12-16).
// A WebView around https://swimmeet.studio that:
//  - shows up in Android's "Open with" and "Share" sheets for Hy-Tek meet files
//    (.zip, .hy3, .cl2, .hyv, .ev3, .sd3) and hands the file to the page, which
//    opens it on Import & export (window.SwimmeetAndroid.takeFiles());
//  - lets the page's file buttons pick files, save/share exports, print, keep
//    the screen on for lane timers, and open email links in the mail app.
//  - Continue with Google / Apple (2026-12-17): Google through Android's own
//    account picker (Google refuses sign-in inside a web view), the ID token goes
//    to the page (SwimmeetAndroid.googleSignIn()); Apple in a sign-in window over
//    the app, so Firebase's popup flow finishes inside the app.

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.os.Environment;
import android.os.Message;
import android.os.Parcelable;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final String TAG = "Swimmeet";
    private static final String WEB_TAG = "SwimmeetWeb";
    private static final long MAX_BYTES = 25L * 1024 * 1024;   // meet files are a few KB to ~1 MB
    private static final int REQ_CHOOSER = 41;
    private static final String HANDLED = "swimmeet_handled";

    private WebView web;
    private String startUrl;
    private String homeHost;
    private volatile String pageHost = "";
    private final List<JSONObject> pending = new ArrayList<>();
    private String lastUris = "";
    private long lastUrisAt;
    private ValueCallback<Uri[]> chooserCallback;
    private WebView printView;   // kept alive until the print job is handed over
    private StoreBilling store;   // Google Play subscriptions, made on first use
    private FrameLayout root;
    private LinearLayout authSheet;   // Apple's sign-in window, over the app
    private WebView authView;
    private int googleRequest;                       // the newest Google request; older answers are dropped
    private CancellationSignal googleCancel;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        startUrl = BuildConfig.START_URL;
        if (BuildConfig.DEBUG) {
            // The emulator check loads a local copy of the site from the build machine.
            String o = getIntent().getStringExtra("start_url");
            if (o != null && !o.isEmpty()) startUrl = o;
            WebView.setWebContentsDebuggingEnabled(true);
        }
        homeHost = Uri.parse(startUrl).getHost();

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        fitAroundSystemBars(root);
        setUpWebView();

        if (saved != null) web.restoreState(saved);
        if (saved == null || web.getUrl() == null) web.loadUrl(startUrl);
        handleIntent(getIntent(), "start");
    }

    // Draw edge to edge, then pad the page so the status bar, navigation bar and
    // keyboard never cover it (Android 15 always draws apps edge to edge).
    private void fitAroundSystemBars(View root) {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime()
                        | WindowInsets.Type.displayCutout());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
    }

    private void setUpWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);   // start tone and loading video
        s.setSupportMultipleWindows(true);
        // Firebase's sign-in helper runs in a frame from timeathon.firebaseapp.com inside the page;
        // it needs its cookies to hand the Apple sign-in result back to the page.
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " SwimmeetAndroid/" + BuildConfig.VERSION_NAME);
        web.addJavascriptInterface(new Bridge(), "SwimmeetAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;
                Uri u = req.getUrl();
                if (isHome(u)) return false;
                openOutside(u);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                pageHost = hostOf(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageHost = hostOf(url);
                tellPage();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                Log.w(TAG, "page failed: " + err.getDescription());
                String html = "<!DOCTYPE html><meta name=viewport content='width=device-width,initial-scale=1'>"
                        + "<body style=\"font-family:sans-serif;color:#0A1626;text-align:center;padding:60px 24px\">"
                        + "<h2>No connection</h2><p style='font-size:18px'>Swim Meet Studio needs the internet to open.</p>"
                        + "<a href='" + startUrl + "' style='display:inline-block;margin-top:16px;padding:16px 28px;"
                        + "background:#1E88E5;color:#fff;border-radius:12px;font-size:20px;font-weight:800;"
                        + "text-decoration:none'>Try again</a></body>";
                view.loadDataWithBaseURL(startUrl, html, "text/html", "utf-8", startUrl);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(WEB_TAG, m.message());
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooserCallback != null) chooserCallback.onReceiveValue(null);
                chooserCallback = cb;
                // Hy-Tek files have no MIME type Android knows, so show every file.
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(i, REQ_CHOOSER);
                } catch (ActivityNotFoundException e) {
                    chooserCallback = null;
                    return false;
                }
                return true;
            }

            // A link with target=_blank: open it in the browser or the right app.
            // Firebase's sign-in window (Continue with Apple) opens over the app instead.
            @Override
            public boolean onCreateWindow(WebView view, boolean dialog, boolean gesture, Message msg) {
                if (!trusted()) return false;
                WebView temp = new WebView(MainActivity.this);
                WebSettings ts = temp.getSettings();
                ts.setJavaScriptEnabled(true);
                ts.setDomStorageEnabled(true);
                ts.setAllowFileAccess(false);
                ts.setAllowContentAccess(false);
                ts.setUserAgentString(web.getSettings().getUserAgentString());
                CookieManager.getInstance().setAcceptThirdPartyCookies(temp, true);
                temp.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                        Uri u = r.getUrl();
                        if (v == authView) {
                            if (isSignInPage(u)) return false;
                            openOutside(u);
                            return true;
                        }
                        if (isAuthStart(u)) { showAuthSheet(v); return false; }
                        openOutside(u);
                        v.destroy();
                        return true;
                    }

                    @Override
                    public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                        // Some WebViews load a new window's first address without asking above.
                        if (v != authView && url != null && isAuthStart(Uri.parse(url))) showAuthSheet(v);
                    }
                });
                temp.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onCloseWindow(WebView w) {   // Firebase closes it when sign-in is done
                        if (w == authView) closeAuthSheet(false);
                    }

                    @Override
                    public boolean onConsoleMessage(ConsoleMessage m) {
                        Log.i(WEB_TAG, "[sign-in window] " + m.message());
                        return true;
                    }
                });
                ((WebView.WebViewTransport) msg.obj).setWebView(temp);
                msg.sendToTarget();
                return true;
            }
        });

        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url.startsWith("http")) openOutside(Uri.parse(url));
        });
    }

    private static String hostOf(String url) {
        try { String h = Uri.parse(url).getHost(); return h == null ? "" : h; } catch (Exception e) { return ""; }
    }

    private boolean isHome(Uri u) {
        String sc = u.getScheme();
        return ("https".equals(sc) || ("http".equals(sc) && BuildConfig.DEBUG))
                && homeHost != null && homeHost.equalsIgnoreCase(u.getHost());
    }

    private boolean trusted() {
        return homeHost != null && homeHost.equalsIgnoreCase(pageHost);
    }

    private void openOutside(Uri u) {
        String sc = u.getScheme() == null ? "" : u.getScheme();
        Intent i = "mailto".equals(sc) || "sms".equals(sc) || "smsto".equals(sc)
                ? new Intent(Intent.ACTION_SENDTO, u) : new Intent(Intent.ACTION_VIEW, u);
        if ("intent".equals(sc)) return;   // never start app intents built by a page
        try { startActivity(i); } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No app on this phone can open that.", Toast.LENGTH_SHORT).show();
        }
    }

    // ── Continue with Apple: Firebase's sign-in window, over the app ─────────
    private boolean isAuthStart(Uri u) {
        return "https".equals(u.getScheme()) && BuildConfig.AUTH_HOST.equalsIgnoreCase(u.getHost())
                && u.getPath() != null && u.getPath().startsWith("/__/auth/");
    }

    // Pages the sign-in window may show: Firebase's handler and Apple's sign-in.
    private boolean isSignInPage(Uri u) {
        if (!"https".equals(u.getScheme()) || u.getHost() == null) return false;
        String h = u.getHost().toLowerCase();
        return h.equals(BuildConfig.AUTH_HOST) || h.equals("apple.com") || h.endsWith(".apple.com");
    }

    private void showAuthSheet(WebView v) {
        if (authView == v) return;
        if (authView != null) closeAuthSheet(false);
        authView = v;
        authSheet = new LinearLayout(this);
        authSheet.setOrientation(LinearLayout.VERTICAL);
        authSheet.setBackgroundColor(Color.WHITE);
        authSheet.setClickable(true);   // taps stay in the sheet
        Button cancel = new Button(this);
        cancel.setText("✕  Cancel sign-in");
        cancel.setAllCaps(false);
        cancel.setTextSize(18);
        cancel.setTextColor(Color.parseColor("#0A1626"));
        cancel.setGravity(Gravity.CENTER);
        cancel.setMinHeight((int) (56 * getResources().getDisplayMetrics().density));
        cancel.setOnClickListener(x -> closeAuthSheet(true));
        authSheet.addView(cancel, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        authSheet.addView(v, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(authSheet, new FrameLayout.LayoutParams(-1, -1));
        Log.i(TAG, "sign-in window opened");
    }

    private void closeAuthSheet(boolean byUser) {
        if (authSheet == null) return;
        root.removeView(authSheet);
        authSheet.removeAllViews();
        if (authView != null) authView.destroy();
        authSheet = null;
        authView = null;
        Log.i(TAG, "sign-in window closed" + (byUser ? " by the user" : ""));
        if (byUser) sendSignIn("apple", null, "cancelled");
    }

    // ── Continue with Google: Android's account picker, ID token to the page ─
    private void startGoogleSignIn() {
        // A second tap while Android is still working on the first: drop the first and start again,
        // so the page always gets an answer (before 1.3 the second tap was ignored and the page waited).
        if (googleCancel != null) { Log.i(TAG, "google: starting again"); googleCancel.cancel(); }
        final int id = ++googleRequest;
        final CancellationSignal cancel = new CancellationSignal();
        googleCancel = cancel;
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_WEB_CLIENT_ID).build();
        GetCredentialRequest req = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager.create(this).getCredentialAsync(this, req, cancel, getMainExecutor(),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse r) {
                        if (id != googleRequest) return;
                        googleCancel = null;
                        Credential c = r.getCredential();
                        if (c instanceof CustomCredential
                                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                            try {
                                String token = GoogleIdTokenCredential.createFrom(c.getData()).getIdToken();
                                Log.i(TAG, "google: got an ID token");
                                sendSignIn("google", token, null);
                                return;
                            } catch (Exception e) {
                                Log.w(TAG, "google: unreadable credential: " + e);
                            }
                        } else {
                            Log.w(TAG, "google: unexpected credential " + c.getType());
                        }
                        sendSignIn("google", null, "failed");
                    }

                    @Override
                    public void onError(GetCredentialException e) {
                        if (id != googleRequest) { Log.i(TAG, "google: earlier request ended (" + e.getType() + ")"); return; }
                        googleCancel = null;
                        String msg = String.valueOf(e.getMessage());
                        String code;
                        if (e instanceof GetCredentialCancellationException) code = "cancelled";
                        else if (e instanceof NoCredentialException) code = "no-account";
                        // Google answers this way until Firebase knows the app's signing key.
                        else if (msg.contains("[10]") || msg.contains("28444") || msg.toLowerCase().contains("developer console")) code = "not-set-up";
                        else code = "failed";
                        Log.w(TAG, "google: " + code + " (" + e.getType() + ": " + msg + ")");
                        sendSignIn("google", null, code);
                    }
                });
    }

    private void sendSignIn(String provider, String idToken, String error) {
        if (web == null || !trusted()) return;
        JSONObject d = new JSONObject();
        try {
            d.put("provider", provider);
            if (idToken != null) d.put("idToken", idToken);
            if (error != null) d.put("error", error);
        } catch (JSONException ignored) { }
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('swimmeet-android-signin',{detail:" + d + "}))", null);
    }

    // ── Files from "Open with" and "Share" ──────────────────────────────────
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent, "new");
    }

    private void handleIntent(Intent intent, String when) {
        if (intent == null || intent.getBooleanExtra(HANDLED, false)) return;
        String action = intent.getAction();
        final List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            uris.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(action)) {
            Parcelable p = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (p instanceof Uri) uris.add((Uri) p);
            else addClip(intent.getClipData(), uris);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Parcelable> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) for (Parcelable p : list) if (p instanceof Uri) uris.add((Uri) p);
            if (uris.isEmpty()) addClip(intent.getClipData(), uris);
        }
        intent.putExtra(HANDLED, true);
        if (uris.isEmpty()) return;
        // The same file handed over twice in a row (a relaunch, a double tap) comes in once.
        String key = uris.toString();
        long now = SystemClock.elapsedRealtime();
        Log.i(TAG, "intent " + action + " (" + when + "): " + uris.size() + " file(s)");
        if (key.equals(lastUris) && now - lastUrisAt < 5000) { Log.i(TAG, "same file(s) again, skipped"); return; }
        lastUris = key;
        lastUrisAt = now;
        final String type = intent.getType();
        new Thread(() -> {
            List<JSONObject> got = new ArrayList<>();
            for (Uri u : uris) got.add(readFile(u, type));
            synchronized (pending) { pending.addAll(got); }
            runOnUiThread(this::tellPage);
        }).start();
    }

    private static void addClip(ClipData c, List<Uri> out) {
        if (c == null) return;
        for (int i = 0; i < c.getItemCount(); i++) if (c.getItemAt(i).getUri() != null) out.add(c.getItemAt(i).getUri());
    }

    private JSONObject readFile(Uri u, String intentType) {
        JSONObject o = new JSONObject();
        ContentResolver cr = getContentResolver();
        String name = null;
        try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) name = c.getString(0);
        } catch (Exception ignored) { }
        if (name == null || name.isEmpty()) name = u.getLastPathSegment();
        if (name == null || name.isEmpty()) name = "meet file";
        if (name.contains("/")) name = name.substring(name.lastIndexOf('/') + 1);
        String mime = null;
        try { mime = cr.getType(u); } catch (Exception ignored) { }
        if (mime == null) mime = intentType;
        try {
            o.put("name", name);
            o.put("mime", mime == null ? "" : mime);
            try (InputStream in = cr.openInputStream(u)) {
                if (in == null) throw new Exception("no stream");
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                int n;
                long total = 0;
                while ((n = in.read(b)) > 0) {
                    total += n;
                    if (total > MAX_BYTES) { o.put("error", "too big"); return o; }
                    buf.write(b, 0, n);
                }
                o.put("size", total);
                o.put("b64", Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP));
                Log.i(TAG, "received " + name + " (" + total + " bytes, " + mime + ")");
            }
        } catch (Exception e) {
            Log.w(TAG, "couldn't read " + u + ": " + e);
            try { o.put("error", "unreadable"); } catch (JSONException ignored) { }
        }
        return o;
    }

    // The page listens for this and then calls SwimmeetAndroid.takeFiles().
    private void tellPage() {
        boolean any;
        synchronized (pending) { any = !pending.isEmpty(); }
        if (any && web != null) web.evaluateJavascript("window.dispatchEvent(new Event('swimmeet-android-files'))", null);
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        if (req != REQ_CHOOSER) { super.onActivityResult(req, result, data); return; }
        if (chooserCallback == null) return;
        Uri[] out = null;
        if (result == RESULT_OK && data != null) {
            List<Uri> l = new ArrayList<>();
            addClip(data.getClipData(), l);
            if (l.isEmpty() && data.getData() != null) l.add(data.getData());
            out = l.toArray(new Uri[0]);
        }
        chooserCallback.onReceiveValue(out);
        chooserCallback = null;
    }

    // Back: a sign-in window closes first. Then the page gets the first say
    // (window.swimmeetBack closes a sheet or goes back one page in the app).
    // Only when the page has nothing to go back to does the app leave.
    private boolean backAsking;

    @Override
    public void onBackPressed() {
        if (authSheet != null) { if (authView != null && authView.canGoBack()) authView.goBack(); else closeAuthSheet(true); return; }
        if (web == null) { super.onBackPressed(); return; }
        if (backAsking) return;
        backAsking = true;
        web.evaluateJavascript("(function(){try{return !!(window.swimmeetBack&&window.swimmeetBack());}catch(e){return false;}})()", r -> {
            backAsking = false;
            if ("true".equals(r)) return;
            if (web.canGoBack()) web.goBack();
            else super.onBackPressed();
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    private synchronized StoreBilling store() {
        if (store == null) store = new StoreBilling(this, web);
        return store;
    }

    // ── What the page can ask for (window.SwimmeetAndroid) ──────────────────
    class Bridge {
        @JavascriptInterface
        public String version() { return BuildConfig.VERSION_NAME; }

        // Continue with Google: answered with a 'swimmeet-android-signin' event.
        @JavascriptInterface
        public void googleSignIn() {
            if (!trusted()) return;
            runOnUiThread(MainActivity.this::startGoogleSignIn);
        }

        // Files that came from "Open with" / "Share", as JSON [{name, mime, size, b64}].
        @JavascriptInterface
        public String takeFiles() {
            if (!trusted()) return "[]";
            JSONArray a = new JSONArray();
            synchronized (pending) {
                for (JSONObject o : pending) a.put(o);
                pending.clear();
            }
            return a.toString();
        }

        // An export (results, entries, events…): saved in Downloads/Swim Meet Studio,
        // then the phone's share sheet opens so it can go by text or email.
        @JavascriptInterface
        public String shareFile(String name, String mime, String b64) {
            if (!trusted()) return "error";
            try {
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, type);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Swim Meet Studio");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                ContentResolver cr = getContentResolver();
                Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) return "error";
                try (OutputStream os = cr.openOutputStream(u)) { os.write(bytes); }
                v.clear();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                cr.update(u, v, null, null);
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this, "Saved to Downloads › Swim Meet Studio", Toast.LENGTH_SHORT).show();
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(type);
                    send.putExtra(Intent.EXTRA_STREAM, u);
                    send.putExtra(Intent.EXTRA_SUBJECT, name);
                    send.setClipData(ClipData.newRawUri(name, u));
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try { startActivity(Intent.createChooser(send, name)); } catch (Exception ignored) { }
                });
                return "shared";
            } catch (Exception e) {
                Log.w(TAG, "save failed: " + e);
                return "error";
            }
        }

        // Results, heat sheets and labels: the phone's print screen (also "Save as PDF").
        @JavascriptInterface
        public void printHtml(String title, String html) {
            if (!trusted()) return;
            runOnUiThread(() -> {
                WebView pv = new WebView(MainActivity.this);
                printView = pv;
                pv.getSettings().setJavaScriptEnabled(false);
                pv.setWebViewClient(new WebViewClient() {
                    private boolean sent;
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (sent) return;
                        sent = true;
                        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                        String job = title == null || title.isEmpty() ? "Swim Meet Studio" : title;
                        pm.print(job, view.createPrintDocumentAdapter(job), new PrintAttributes.Builder().build());
                    }
                });
                pv.loadDataWithBaseURL(startUrl, html, "text/html", "utf-8", null);
            });
        }

        // Hosting subscriptions through Google Play. Answers come back as window.__storeEvent(...).
        @JavascriptInterface
        public void storeProducts(String idsJson) { if (trusted()) store().products(idsJson); }

        @JavascriptInterface
        public void storeBuy(String productId, String accountHash, String accountUuid) { if (trusted()) store().buy(productId, accountHash); }

        @JavascriptInterface
        public void storeRestore() { if (trusted()) store().restore(); }

        @JavascriptInterface
        public void storeManage(String productId) { if (trusted()) store().manage(productId); }

        // Lane timers: keep the screen on while timing.
        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }
}
