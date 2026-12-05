package in.ruxs.app;

import android.net.Uri;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.Logger;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Capacitor's client plus the bundled "Can't reach RUXs" page when a page fails to load. */
class ShellWebViewClient extends BridgeWebViewClient {

    private static final String OFFLINE_ASSET = "public/index.html";
    private static final String RETRY_PLACEHOLDER = "__RUXS_RETRY_URL__";

    private final Bridge bridge;
    private String offlineHtml;

    ShellWebViewClient(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        if (RuxsShellPlugin.isServiceWorkerScript(request.getUrl())) return RuxsShellPlugin.notFound();
        return super.shouldInterceptRequest(view, request);
    }

    @Override
    public void onPageCommitVisible(WebView view, String url) {
        super.onPageCommitVisible(view, url);
        RuxsShellPlugin.firstPageShown = true;
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        super.onReceivedError(view, request, error);
        if (request.isForMainFrame()) showOffline(view, request.getUrl());
    }

    @Override
    public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
        super.onReceivedHttpError(view, request, errorResponse);
        int status = errorResponse.getStatusCode();
        if (request.isForMainFrame() && (status == 502 || status == 503 || status == 504)) {
            showOffline(view, request.getUrl());
        }
    }

    private void showOffline(WebView view, Uri failed) {
        RuxsShellPlugin.firstPageShown = true;
        String scheme = RuxsShellPlugin.lower(failed.getScheme());
        if (!"https".equals(scheme)) return;
        // Retry the page that failed when it is ours; otherwise go home.
        String retry = RuxsShellPlugin.isAppHost(failed.getHost()) ? failed.toString() : RuxsShellPlugin.APP_HOME;
        String html = offlineHtml();
        if (html == null) return;
        String safe = retry.replace("\\", "").replace("\"", "%22").replace("<", "%3C").replace(">", "%3E");
        view.loadDataWithBaseURL(null, html.replace(RETRY_PLACEHOLDER, safe), "text/html", "UTF-8", null);
    }

    private String offlineHtml() {
        if (offlineHtml != null) return offlineHtml;
        try (InputStream in = bridge.getContext().getAssets().open(OFFLINE_ASSET)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
            offlineHtml = new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            Logger.error("Offline page missing from the bundle", e);
        }
        return offlineHtml;
    }
}
