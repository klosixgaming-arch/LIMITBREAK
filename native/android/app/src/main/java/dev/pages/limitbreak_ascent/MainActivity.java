package dev.pages.limitbreak_ascent;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Keep navigation on the production origin. The game validates and confirms guild enrollment. */
public final class MainActivity extends LauncherActivity {
    @Override
    protected void onCreate(Bundle state) {
        String root = getString(R.string.launch_url);
        Intent incoming = getIntent();
        String candidate = Intent.ACTION_VIEW.equals(incoming.getAction()) ? incoming.getDataString() : null;
        String url = GuildLink.destination(root, candidate);
        setIntent(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        super.onCreate(state);
    }
}
