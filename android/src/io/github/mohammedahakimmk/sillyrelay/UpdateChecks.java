package io.github.mohammedahakimmk.sillyrelay;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import org.json.JSONException;

import java.io.IOException;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class UpdateChecks {
    private static final long NORMAL_INTERVAL = 30 * 60_000L;
    private static final long RETRY_INTERVAL = 5 * 60_000L;
    private static final long MANUAL_INTERVAL = 15_000L;
    private static final String ATTEMPT_KEY = "lastAttempt";
    private static final String SUCCESS_KEY = "lastSuccess";
    private static final String TAG_KEY = "availableTag";
    private static final String URL_KEY = "availableUrl";

    interface Callback {
        void complete(Result result);
    }

    static final class Result {
        final boolean checked;
        final GitHubReleases.Release release;

        Result(boolean checked, GitHubReleases.Release release) {
            this.checked = checked;
            this.release = release;
        }
    }

    private final String installedVersion;
    private final SharedPreferences preferences;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ArrayList<Callback> callbacks = new ArrayList<>();

    private GitHubReleases.Release available;
    private Result lastResult;
    private long lastCompleted;
    private boolean checking;
    private boolean closed;

    UpdateChecks(Context context, String installedVersion) {
        this.installedVersion = installedVersion;
        preferences = context.getSharedPreferences("silly-relay-updates", Context.MODE_PRIVATE);
        available = GitHubReleases.cachedRelease(
            preferences.getString(TAG_KEY, ""), preferences.getString(URL_KEY, ""), installedVersion);
    }

    GitHubReleases.Release available() {
        return available;
    }

    void check(boolean manual, Callback callback) {
        if (closed) {
            return;
        }
        if (checking) {
            if (manual) {
                callbacks.add(callback);
            }
            return;
        }
        if (manual && lastResult != null && SystemClock.elapsedRealtime() - lastCompleted < MANUAL_INTERVAL) {
            callback.complete(lastResult);
            return;
        }
        long now = System.currentTimeMillis();
        if (!manual && ordinaryCheckIsThrottled(now)) {
            return;
        }

        checking = true;
        callbacks.add(callback);
        preferences.edit().putLong(ATTEMPT_KEY, now).apply();
        worker.execute(() -> {
            Result result;
            try {
                result = new Result(true, GitHubReleases.check(installedVersion));
            } catch (IOException | JSONException unavailable) {
                result = new Result(false, null);
            }
            Result completed = result;
            ui.post(() -> finish(completed));
        });
    }

    private boolean ordinaryCheckIsThrottled(long now) {
        long success = preferences.getLong(SUCCESS_KEY, 0);
        long attempt = preferences.getLong(ATTEMPT_KEY, 0);
        return recent(now, success, NORMAL_INTERVAL) || recent(now, attempt, RETRY_INTERVAL);
    }

    private static boolean recent(long now, long mark, long interval) {
        return mark > 0 && mark <= now && now - mark < interval;
    }

    private void finish(Result result) {
        if (closed) {
            return;
        }
        checking = false;
        lastResult = result;
        lastCompleted = SystemClock.elapsedRealtime();
        if (result.checked) {
            available = result.release;
            SharedPreferences.Editor editor = preferences.edit().putLong(SUCCESS_KEY, System.currentTimeMillis());
            if (available == null) {
                editor.remove(TAG_KEY).remove(URL_KEY);
            } else {
                editor.putString(TAG_KEY, available.tag).putString(URL_KEY, available.downloadUrl);
            }
            editor.apply();
        }

        ArrayList<Callback> waiting = new ArrayList<>(callbacks);
        callbacks.clear();
        for (Callback callback : waiting) {
            callback.complete(result);
        }
    }

    void close() {
        closed = true;
        callbacks.clear();
        worker.shutdownNow();
    }
}
