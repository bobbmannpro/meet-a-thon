package studio.swimmeet.app;

// 2026-12-16 Hosting subscriptions through Google Play ($15 a month, $100 a year).
// The page asks through window.SwimmeetAndroid.store*(); every answer comes back as
// window.__storeEvent({ type: "products" | "purchase" | "restored" | "cancel" | "error", ... }).
// The page then sends each purchase token to the storeVerify function, which checks it with
// Google Play, acknowledges it and switches hosting on for the signed-in account.

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebView;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

final class StoreBilling {
    private static final String TAG = "SwimmeetStore";
    private final Activity activity;
    private final WebView web;
    private final BillingClient client;
    private final Map<String, ProductDetails> details = new HashMap<>();
    private final List<Runnable> waiting = new ArrayList<>();
    private boolean connecting;

    StoreBilling(Activity a, WebView w) {
        activity = a;
        web = w;
        client = BillingClient.newBuilder(a)
                .setListener(this::onPurchases)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
    }

    // Runs r once Play Billing is connected (connects on first use).
    private void ready(Runnable r) {
        if (client.isReady()) { r.run(); return; }
        synchronized (waiting) { waiting.add(r); if (connecting) return; connecting = true; }
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult res) {
                List<Runnable> run;
                synchronized (waiting) { connecting = false; run = new ArrayList<>(waiting); waiting.clear(); }
                if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) { error("Google Play isn't available on this phone.", res); return; }
                for (Runnable x : run) x.run();
            }
            @Override public void onBillingServiceDisconnected() { synchronized (waiting) { connecting = false; } }
        });
    }

    void products(String idsJson) {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        try {
            JSONArray ids = new JSONArray(idsJson);
            for (int i = 0; i < ids.length() && i < 10; i++)
                list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(ids.getString(i)).setProductType(BillingClient.ProductType.SUBS).build());
        } catch (Exception e) { error("Bad plan list.", null); return; }
        if (list.isEmpty()) return;
        ready(() -> client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (res, result) -> {
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) { error("Couldn't load the plans from Google Play.", res); return; }
            JSONArray out = new JSONArray();
            for (ProductDetails d : result.getProductDetailsList()) {
                details.put(d.getProductId(), d);
                List<ProductDetails.SubscriptionOfferDetails> offers = d.getSubscriptionOfferDetails();
                if (offers == null || offers.isEmpty()) continue;
                List<ProductDetails.PricingPhase> phases = offers.get(0).getPricingPhases().getPricingPhaseList();
                ProductDetails.PricingPhase last = phases.get(phases.size() - 1);
                try { out.put(new JSONObject().put("id", d.getProductId()).put("price", last.getFormattedPrice()).put("period", last.getBillingPeriod())); }
                catch (Exception ignored) { }
            }
            send(obj("products").putOpt("products", out));
        }));
    }

    void buy(String productId, String accountHash) {
        ready(() -> {
            ProductDetails d = details.get(productId);
            if (d == null || d.getSubscriptionOfferDetails() == null || d.getSubscriptionOfferDetails().isEmpty()) { error("That plan isn't available yet.", null); return; }
            String offer = d.getSubscriptionOfferDetails().get(0).getOfferToken();
            BillingFlowParams.Builder p = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(
                            BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).setOfferToken(offer).build()));
            if (accountHash != null && accountHash.matches("[0-9a-f]{64}")) p.setObfuscatedAccountId(accountHash);
            activity.runOnUiThread(() -> {
                BillingResult r = client.launchBillingFlow(activity, p.build());
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) error("Google Play couldn't start the purchase.", r);
            });
        });
    }

    void restore() {
        ready(() -> client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(), (res, purchases) -> {
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) { error("Couldn't reach Google Play.", res); return; }
            send(obj("restored").putOpt("purchases", toJson(purchases)));
        }));
    }

    // Play's own subscriptions page for this app (cancel, change card).
    void manage(String productId) {
        String u = "https://play.google.com/store/account/subscriptions?package=" + activity.getPackageName()
                + (productId != null && productId.matches("[a-z0-9._]{1,60}") ? "&sku=" + productId : "");
        activity.runOnUiThread(() -> {
            try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); } catch (Exception ignored) { }
        });
    }

    private void onPurchases(BillingResult res, List<Purchase> purchases) {
        int code = res.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) { send(obj("cancel")); return; }
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) { restore(); return; }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null) { error("The purchase didn't go through.", res); return; }
        send(obj("purchase").putOpt("purchases", toJson(purchases)));
    }

    private JSONArray toJson(List<Purchase> purchases) {
        JSONArray a = new JSONArray();
        if (purchases == null) return a;
        for (Purchase p : purchases) {
            for (String id : p.getProducts()) {
                try {
                    a.put(new JSONObject().put("productId", id).put("token", p.getPurchaseToken())
                            .put("pending", p.getPurchaseState() == Purchase.PurchaseState.PENDING));
                } catch (Exception ignored) { }
            }
        }
        return a;
    }

    private void error(String msg, BillingResult r) {
        if (r != null) Log.w(TAG, msg + " " + r.getResponseCode() + " " + r.getDebugMessage());
        send(obj("error").putOpt("message", msg));
    }

    private static Obj obj(String type) { return new Obj(type); }

    private void send(Obj o) {
        String js = "window.__storeEvent&&window.__storeEvent(" + o.json + ")";
        activity.runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    // Small JSONObject wrapper so putOpt can chain without checked exceptions.
    static final class Obj {
        final JSONObject json = new JSONObject();
        Obj(String type) { putOpt("type", type); }
        Obj putOpt(String k, Object v) { try { json.put(k, v); } catch (Exception ignored) { } return this; }
    }
}
