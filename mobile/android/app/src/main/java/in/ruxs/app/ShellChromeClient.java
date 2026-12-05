package in.ruxs.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * Capacitor's chrome client plus pop-up windows.
 *
 * Razorpay Checkout opens bank, card 3-D Secure and wallet pages with window.open() and
 * waits for that window to report back. The pop-up gets its own WebView in a full-screen
 * sheet, so window.opener keeps working and the app's page stays where it was.
 * Ordinary target="_blank" links take the same route and are sent on: ruxs.in pages to the
 * main WebView, everything else to the app or browser that owns it.
 */
class ShellChromeClient extends BridgeWebChromeClient {

    private final Bridge bridge;
    private final RuxsShellPlugin shell;

    ShellChromeClient(Bridge bridge, RuxsShellPlugin shell) {
        super(bridge);
        this.bridge = bridge;
        this.shell = shell;
    }

    @Override
    public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
        Activity activity = bridge.getActivity();
        if (!isUserGesture || activity == null || activity.isFinishing() || !(resultMsg.obj instanceof WebView.WebViewTransport)) {
            return false;
        }
        Popup popup = new Popup(activity, view);
        ((WebView.WebViewTransport) resultMsg.obj).setWebView(popup.webView);
        resultMsg.sendToTarget();
        return true;
    }

    private final class Popup {

        final WebView webView;
        private final Activity activity;
        private final WebView opener;
        private Dialog dialog;
        private TextView hostLabel;
        private boolean closed = false;

        @SuppressLint("SetJavaScriptEnabled")
        Popup(Activity activity, WebView opener) {
            this.activity = activity;
            this.opener = opener;
            webView = new WebView(activity);
            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setSupportMultipleWindows(false);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setUserAgentString(opener.getSettings().getUserAgentString());
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

            webView.setWebViewClient(
                new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                        return route(request.getUrl());
                    }

                    @Override
                    public void onPageStarted(WebView v, String url, Bitmap favicon) {
                        if (url != null && (url.startsWith("https://") || url.startsWith("http://"))) show(Uri.parse(url).getHost());
                    }
                }
            );
            webView.setWebChromeClient(
                new WebChromeClient() {
                    @Override
                    public void onCloseWindow(WebView window) {
                        close();
                    }
                }
            );
        }

        /** True when the pop-up must not load this URL itself. */
        private boolean route(Uri url) {
            String scheme = RuxsShellPlugin.lower(url.getScheme());
            if (scheme == null) return true;
            if (scheme.equals("about") || scheme.equals("data") || scheme.equals("blob")) return false;
            if (!scheme.equals("https") && !scheme.equals("http")) {
                if (!scheme.equals("file") && !scheme.equals("content") && !scheme.equals("javascript")) shell.openInApp(url);
                if (dialog == null) close();
                return true;
            }
            if (dialog != null) return false; // a payment page moving on to the bank and back
            if (RuxsShellPlugin.isRazorpayHost(url.getHost())) return false;
            if (RuxsShellPlugin.isAppHost(url.getHost())) {
                opener.loadUrl(url.toString());
            } else {
                shell.openInBrowser(url);
            }
            close();
            return true;
        }

        private void show(String host) {
            if (closed) return;
            if (hostLabel != null) hostLabel.setText(host == null ? "" : host);
            if (dialog != null || activity.isFinishing()) return;

            LinearLayout root = new LinearLayout(activity);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setBackgroundColor(0xFFFFFDF8);
            root.setFitsSystemWindows(true);
            webView.setBackgroundColor(Color.WHITE);

            LinearLayout bar = new LinearLayout(activity);
            bar.setOrientation(LinearLayout.HORIZONTAL);
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setBackgroundColor(0xFFFFFDF8);
            int pad = dp(16);
            bar.setPadding(pad, 0, dp(4), 0);

            hostLabel = new TextView(activity);
            hostLabel.setText(host == null ? "" : host);
            hostLabel.setTextColor(0xFF20241F);
            hostLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            hostLabel.setSingleLine(true);
            bar.addView(hostLabel, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            TextView closeButton = new TextView(activity);
            closeButton.setText("Close");
            closeButton.setTextColor(0xFFBD4B2A);
            closeButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
            closeButton.setTypeface(Typeface.DEFAULT_BOLD);
            closeButton.setGravity(Gravity.CENTER);
            closeButton.setPadding(pad, 0, pad, 0);
            closeButton.setMinHeight(dp(48));
            closeButton.setMinWidth(dp(48));
            closeButton.setClickable(true);
            closeButton.setFocusable(true);
            closeButton.setOnClickListener((v) -> close());
            bar.addView(closeButton, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));

            root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)));
            root.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

            dialog = new Dialog(activity, android.R.style.Theme_DeviceDefault_Light_NoActionBar);
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            dialog.setContentView(root);
            Window window = dialog.getWindow();
            if (window != null) {
                // Dark status and navigation bar icons on the cream bar.
                WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, root);
                bars.setAppearanceLightStatusBars(true);
                bars.setAppearanceLightNavigationBars(true);
            }
            dialog.setOnKeyListener((d, keyCode, event) -> {
                if (keyCode != KeyEvent.KEYCODE_BACK || event.getAction() != KeyEvent.ACTION_UP) return false;
                if (webView.canGoBack()) webView.goBack();
                else close();
                return true;
            });
            dialog.setOnDismissListener((d) -> close());
            dialog.show();
        }

        /** Destroying the WebView is what tells the opener (window.closed) that the pop-up is gone. */
        private void close() {
            if (closed) return;
            closed = true;
            Dialog shown = dialog;
            dialog = null;
            if (shown != null && shown.isShowing()) {
                try {
                    shown.dismiss();
                } catch (IllegalArgumentException ignored) {
                    // the activity went away first
                }
            }
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) parent.removeView(webView);
            // Not inside a WebView callback: destroy on the next loop turn.
            new Handler(Looper.getMainLooper()).post(webView::destroy);
        }

        private int dp(int value) {
            return Math.round(value * activity.getResources().getDisplayMetrics().density);
        }
    }
}
