package io.github.mohammedahakimmk.sillyrelay;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Locale;
import java.util.regex.Pattern;

public final class MainActivity extends Activity {
    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String ENTRY = "https://" + LOCAL_HOST + "/play/index.html?native=1";
    private static final String UPDATE_LINK = "https://" + LOCAL_HOST + "/play/check-updates";
    private static final int BLUEBERRY = Color.rgb(33, 24, 60);
    private static final Pattern ASSET_PATH = Pattern.compile("/play/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+");

    private WebView game;
    private UpdateChecks updates;
    private boolean foreground;
    private boolean manualCheckPending;
    private boolean handlingBack;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        updates = new UpdateChecks(getApplicationContext(), installedVersion());

        FrameLayout surface = new FrameLayout(this);
        surface.setBackgroundColor(BLUEBERRY);
        if (Build.VERSION.SDK_INT >= 35) {
            getWindow().setDecorFitsSystemWindows(false);
            surface.setOnApplyWindowInsetsListener((view, windowInsets) -> {
                Insets safeArea = windowInsets.getInsets(
                    WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime());
                view.setPadding(safeArea.left, safeArea.top, safeArea.right, safeArea.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        game = new WebView(this);
        game.setBackgroundColor(BLUEBERRY);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBlockNetworkLoads(true);

        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (UPDATE_LINK.equals(request.getUrl().toString())) {
                    if (request.isForMainFrame()) {
                        requestManualCheck();
                    }
                    return true;
                }
                return !isBundledAsset(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (ENTRY.equals(url)) {
                    publishUpdateBadge();
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"GET".equals(request.getMethod()) || !isBundledAsset(uri)) {
                    return emptyResponse(403, "Forbidden");
                }
                String path = uri.getPath().substring(1);
                try {
                    InputStream asset = getAssets().open(path);
                    String mime = mediaType(path);
                    String encoding = mime.startsWith("text/") || mime.startsWith("application/") ? "UTF-8" : null;
                    return new WebResourceResponse(mime, encoding, 200, "OK",
                        Collections.singletonMap("Cache-Control", "no-store"), asset);
                } catch (IOException unavailable) {
                    return emptyResponse(404, "Not Found");
                }
            }
        });

        surface.addView(game, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(surface);
        game.loadUrl(ENTRY);

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        foreground = true;
        updates.check(false, ignored -> publishUpdateBadge());
    }

    @Override
    protected void onStop() {
        foreground = false;
        super.onStop();
    }

    private String installedVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException missing) {
            throw new IllegalStateException("Silly Relay's package version is unavailable.", missing);
        }
    }

    private void publishUpdateBadge() {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        GitHubReleases.Release release = updates.available();
        String json = release == null ? "null" : "{available:true,version:" + JSONObject.quote(release.version) + "}";
        game.evaluateJavascript(
            "typeof window.sillyRelaySetUpdate === 'function' && window.sillyRelaySetUpdate(" + json + ")",
            null);
    }

    private void requestManualCheck() {
        if (!foreground || manualCheckPending) {
            return;
        }
        manualCheckPending = true;
        game.postDelayed(() -> {
            if (manualCheckPending && foreground) {
                Toast.makeText(this, R.string.updates_checking, Toast.LENGTH_SHORT).show();
            }
        }, 350);
        updates.check(true, result -> {
            manualCheckPending = false;
            publishUpdateBadge();
            if (foreground && !isFinishing() && !isDestroyed()) {
                game.evaluateJavascript(
                    "typeof window.sillyRelayCanShowUpdateDialog === 'function' "
                        + "&& window.sillyRelayCanShowUpdateDialog() === true",
                    isLobby -> {
                        if ("true".equals(isLobby) && foreground && !isFinishing() && !isDestroyed()) {
                            showUpdateResult(result);
                        }
                    });
            }
        });
    }

    private void showUpdateResult(UpdateChecks.Result result) {
        AlertDialog.Builder dialog = new AlertDialog.Builder(this).setTitle(R.string.updates_title);
        if (result.release != null) {
            dialog.setMessage(getString(R.string.updates_available, result.release.version))
                .setPositiveButton(R.string.updates_download, (ignored, which) -> openDownload(result.release))
                .setNegativeButton(android.R.string.cancel, null);
        } else {
            dialog.setMessage(result.checked ? R.string.updates_current : R.string.updates_unavailable)
                .setPositiveButton(android.R.string.ok, null);
        }
        dialog.show();
    }

    private void openDownload(GitHubReleases.Release release) {
        Intent browser = new Intent(Intent.ACTION_VIEW, Uri.parse(release.downloadUrl));
        browser.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(browser);
        } catch (ActivityNotFoundException noBrowser) {
            Toast.makeText(this, R.string.updates_no_browser, Toast.LENGTH_LONG).show();
        }
    }

    private static boolean isBundledAsset(Uri uri) {
        String path = uri.getPath();
        return "https".equals(uri.getScheme())
            && LOCAL_HOST.equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443)
            && path != null
            && ASSET_PATH.matcher(path).matches()
            && !path.endsWith("/.")
            && !path.endsWith("/..");
    }

    private static String mediaType(String path) {
        String name = path.toLowerCase(Locale.ROOT);
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".js") || name.endsWith(".mjs")) return "text/javascript";
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private static WebResourceResponse emptyResponse(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason,
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (handlingBack) {
            return;
        }
        handlingBack = true;
        game.evaluateJavascript(
            "typeof window.sillyRelayBack === 'function' && window.sillyRelayBack() === true",
            handled -> {
                handlingBack = false;
                if (!isFinishing() && !isDestroyed() && !"true".equals(handled)) {
                    if (game.canGoBack()) {
                        game.goBack();
                    } else {
                        finish();
                    }
                }
            });
    }

    @Override
    protected void onDestroy() {
        updates.close();
        FrameLayout surface = (FrameLayout) game.getParent();
        if (surface != null) {
            surface.removeView(game);
        }
        game.destroy();
        super.onDestroy();
    }
}
