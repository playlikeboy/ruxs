package in.ruxs.app;

import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.URLUtil;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Locale;

/**
 * Everything that makes the WebView behave like an app around https://ruxs.in:
 *
 * - links: ruxs.in stays in the WebView (see capacitor.config.ts); upi:, intent:, tel:,
 *   mailto:, whatsapp: and other app links open the matching app; other websites open in
 *   the browser (Capacitor's default)
 * - Google sign-in: Google refuses to run inside a WebView, so the Google step opens in a
 *   Custom Tab and returns through the https://ruxs.in/handler/oauth-callback App Link
 * - App Links: https://ruxs.in/app/... opens that page in the app
 * - Back: goes back in history, and leaves the app at the first page
 * - no connection: shows the bundled "Can't reach RUXs" page (www/index.html). The site's
 *   PWA service worker is kept out of the app, because offline it would answer every page
 *   with a cached copy of the home page
 * - payment pop-ups and downloads (see ShellChromeClient and the download listener)
 *
 * It exposes no methods to JavaScript.
 */
@CapacitorPlugin(name = "RuxsShell")
public class RuxsShellPlugin extends Plugin {

    static final String APP_HOST = "ruxs.in";
    static final String APP_HOME = "https://ruxs.in/app";
    private static final String OAUTH_CALLBACK_PATH = "/handler/oauth-callback";
    private static final String OAUTH_START_PATH = "/auth/oauth/authorize/";
    private static final String PREFS = "ruxs_shell";
    private static final String PREF_OAUTH_STARTED_AT = "oauth_started_at";
    private static final long OAUTH_WINDOW_MS = 15 * 60 * 1000;
    private static final String EXTRA_HANDLED = "in.ruxs.app.HANDLED";
    private static final int BRAND_SURFACE = 0xFFFFFDF8;

    /** Read by MainActivity to hold the launch screen until there is something to show. */
    static volatile boolean firstPageShown = false;

    private long lastCallbackForwardAt = 0;

    @Override
    public void load() {
        firstPageShown = false;
        WebView webView = bridge.getWebView();
        WebSettings settings = webView.getSettings();

        // Razorpay opens bank and wallet pages with window.open(); without this the pop-up
        // would replace the app's own page. ShellChromeClient shows it in a sheet instead.
        settings.setSupportMultipleWindows(true);
        CookieManager.getInstance().setAcceptCookie(true);
        // Razorpay Checkout is a cross-site iframe and keeps its session in cookies.
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        // Passkey sign-in (WebAuthn) for ruxs.in; needs the get_login_creds entry in assetlinks.json.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_AUTHENTICATION)) {
            WebSettingsCompat.setWebAuthenticationSupport(settings, WebSettingsCompat.WEB_AUTHENTICATION_SUPPORT_FOR_APP);
        }

        bridge.setWebViewClient(new ShellWebViewClient(bridge));
        ServiceWorkerController
            .getInstance()
            .setServiceWorkerClient(
                new ServiceWorkerClient() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                        return isServiceWorkerScript(request.getUrl()) ? notFound() : null;
                    }
                }
            );
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
            download(url, userAgent, contentDisposition, mimeType)
        );

        getActivity()
            .getOnBackPressedDispatcher()
            .addCallback(
                getActivity(),
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        WebView view = bridge.getWebView();
                        if (view != null && view.canGoBack()) {
                            view.goBack();
                        } else {
                            // First page: leave the app but keep it warm, like the system Home gesture.
                            getActivity().moveTaskToBack(true);
                        }
                    }
                }
            );
    }

    /**
     * Capacitor installs its own chrome client after plugins load, so MainActivity calls this
     * once the bridge is ready.
     */
    void attachChromeClient() {
        bridge.getWebView().setWebChromeClient(new ShellChromeClient(bridge, this));
    }

    // ---------------------------------------------------------------- links

    /** Called by Capacitor for every navigation; null means "use Capacitor's default". */
    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        String scheme = lower(url.getScheme());
        if (scheme == null) return null;
        Logger.debug("RuxsShell", "navigate " + scheme + "://" + url.getHost() + url.getPath());

        if (!scheme.equals("http") && !scheme.equals("https")) {
            if (scheme.equals("about") || scheme.equals("data") || scheme.equals("blob") || scheme.equals("javascript")) {
                return null;
            }
            if (scheme.equals("file") || scheme.equals("content")) {
                return true; // never navigate the WebView to local files
            }
            openInApp(url);
            return true;
        }

        if (isOAuthStart(url)) {
            startOAuth(url);
            return true;
        }
        return null;
    }

    static boolean isAppHost(String host) {
        String h = lower(host);
        return h != null && (h.equals(APP_HOST) || h.equals("www." + APP_HOST));
    }

    /** The site's PWA service worker (public/sw.js). */
    static boolean isServiceWorkerScript(Uri url) {
        return isAppHost(url.getHost()) && "/sw.js".equals(url.getPath());
    }

    static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    static boolean isRazorpayHost(String host) {
        String h = lower(host);
        return h != null && (h.equals("razorpay.com") || h.endsWith(".razorpay.com"));
    }

    /**
     * The first page of a social sign-in. The Hexclave SDK asks its API for the provider URL
     * with fetch() and then sends the page straight to Google, so Google's own address is the
     * one seen here. The Hexclave authorize path covers the SDK's plain-redirect mode.
     * Add the provider's sign-in host here when another provider is enabled in Hexclave.
     */
    private static boolean isOAuthStart(Uri url) {
        String host = lower(url.getHost());
        String path = url.getPath();
        if (host == null) return false;
        if (host.equals("accounts.google.com")) return true;
        return (host.equals("hexclave.com") || host.endsWith(".hexclave.com")) && path != null && path.contains(OAUTH_START_PATH);
    }

    static String lower(String value) {
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    /** Opens upi:, intent:, tel:, mailto:, whatsapp: and similar links in the app that owns them. */
    void openInApp(Uri url) {
        try {
            if ("intent".equals(lower(url.getScheme()))) {
                Intent intent = Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME);
                // A web page must not be able to aim an intent at a private component of any app.
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.setComponent(null);
                intent.setSelector(null);
                try {
                    getActivity().startActivity(intent);
                } catch (ActivityNotFoundException missing) {
                    String fallback = intent.getStringExtra("browser_fallback_url");
                    if (fallback != null && URLUtil.isHttpsUrl(fallback)) {
                        openInBrowser(Uri.parse(fallback));
                    } else {
                        noAppToast();
                    }
                }
                return;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW, url);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException | URISyntaxException | SecurityException e) {
            noAppToast();
        }
    }

    void openInBrowser(Uri url) {
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException | SecurityException e) {
            noAppToast();
        }
    }

    private void noAppToast() {
        Toast.makeText(getContext(), "No app on this phone can open that link", Toast.LENGTH_SHORT).show();
    }

    private void openCustomTab(Uri url) {
        CustomTabColorSchemeParams colors = new CustomTabColorSchemeParams.Builder()
            .setToolbarColor(BRAND_SURFACE)
            .setNavigationBarColor(BRAND_SURFACE)
            .build();
        CustomTabsIntent tab = new CustomTabsIntent.Builder().setDefaultColorSchemeParams(colors).setShowTitle(true).build();
        try {
            tab.launchUrl(getActivity(), url);
        } catch (ActivityNotFoundException | SecurityException e) {
            openInBrowser(url);
        }
    }

    // ---------------------------------------------------------------- Google sign-in

    /**
     * The sign-in page has already stored its PKCE verifier in the WebView's cookies. Only the
     * provider step leaves the WebView; the callback has to come back here to finish.
     */
    private void startOAuth(Uri url) {
        prefs().edit().putLong(PREF_OAUTH_STARTED_AT, System.currentTimeMillis()).apply();
        openCustomTab(url);
    }

    private boolean consumePendingOAuth() {
        long startedAt = prefs().getLong(PREF_OAUTH_STARTED_AT, 0);
        prefs().edit().remove(PREF_OAUTH_STARTED_AT).apply();
        long age = System.currentTimeMillis() - startedAt;
        return startedAt > 0 && age >= 0 && age < OAUTH_WINDOW_MS;
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // ---------------------------------------------------------------- App Links

    /** Also runs for the launch intent: BridgeActivity passes it here right after the bridge is built. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction()) || intent.getBooleanExtra(EXTRA_HANDLED, false)) return;
        Uri data = intent.getData();
        if (data == null || !"https".equals(lower(data.getScheme())) || !isAppHost(data.getHost())) return;
        intent.putExtra(EXTRA_HANDLED, true); // do not replay if the activity is recreated

        String path = data.getPath() == null ? "" : data.getPath();
        if (path.startsWith(OAUTH_CALLBACK_PATH)) {
            if (consumePendingOAuth()) {
                bridge.getWebView().loadUrl(data.toString());
                return;
            }
            // This sign-in was started in a browser, whose cookies hold the other half. Hand it back.
            long now = System.currentTimeMillis();
            if (now - lastCallbackForwardAt > 5000) {
                lastCallbackForwardAt = now;
                openCustomTab(data);
            }
            return;
        }
        if (path.equals("/app") || path.startsWith("/app/")) {
            bridge.getWebView().loadUrl(data.toString());
        }
    }

    // ---------------------------------------------------------------- downloads

    private void download(String url, String userAgent, String contentDisposition, String mimeType) {
        if (!URLUtil.isHttpsUrl(url)) {
            Toast.makeText(getContext(), "This file can't be downloaded in the app. Open ruxs.in in your browser.", Toast.LENGTH_LONG).show();
            return;
        }
        Uri uri = Uri.parse(url);
        // Before Android 10 saving to Downloads needs a storage permission the app does not ask for.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            openInBrowser(uri);
            return;
        }
        try {
            DownloadManager.Request request = new DownloadManager.Request(uri);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null && isAppHost(uri.getHost())) request.addRequestHeader("Cookie", cookies);
            if (userAgent != null) request.addRequestHeader("User-Agent", userAgent);
            String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
            request.setTitle(name);
            if (mimeType != null) request.setMimeType(mimeType);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(getContext(), "Downloading " + name, Toast.LENGTH_SHORT).show();
        } catch (RuntimeException e) {
            Logger.error("Download failed", e);
            openInBrowser(uri);
        }
    }
}
