package in.ruxs.app;

import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    /** Longest the launch screen may wait for the first page before showing the WebView anyway. */
    private static final long SPLASH_MAX_MS = 2500;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        final long startedAt = SystemClock.elapsedRealtime();
        splash.setKeepOnScreenCondition(() -> !RuxsShellPlugin.firstPageShown && SystemClock.elapsedRealtime() - startedAt < SPLASH_MAX_MS);

        registerPlugin(RuxsShellPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (bridge != null) {
            PluginHandle shell = bridge.getPlugin("RuxsShell");
            if (shell != null && shell.getInstance() instanceof RuxsShellPlugin) {
                ((RuxsShellPlugin) shell.getInstance()).attachChromeClient();
            }
        }
    }
}
