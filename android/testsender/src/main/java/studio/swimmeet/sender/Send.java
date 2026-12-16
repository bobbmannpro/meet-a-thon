package studio.swimmeet.sender;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;

/**
 * adb shell am start -n studio.swimmeet.sender/.Send --es file NAME --es how view|send [--es mime TYPE] [--es start_url URL]
 * Opens or shares one test file with Swim Meet Studio (test copy), through the
 * app's own "Open with" / "Share" filters.
 */
public class Send extends Activity {
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Intent in = getIntent();
        String file = in.getStringExtra("file");
        String how = in.getStringExtra("how");
        String mime = in.getStringExtra("mime");
        if (mime == null) mime = "application/octet-stream";
        Uri u = Uri.parse("content://studio.swimmeet.sender.files/" + Uri.encode(file));
        Intent out;
        if ("send".equals(how)) {
            out = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u);
        } else {
            out = new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addCategory(Intent.CATEGORY_DEFAULT);
        }
        out.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        out.setPackage("studio.swimmeet.app.test");
        String start = in.getStringExtra("start_url");
        if (start != null) out.putExtra("start_url", start);
        try {
            startActivity(out);
            Log.i("SwimSender", "sent " + file + " as " + how + " " + mime);
        } catch (Exception e) {
            Log.e("SwimSender", "no match for " + file + " as " + how + " " + mime + ": " + e);
        }
        finish();
    }
}
