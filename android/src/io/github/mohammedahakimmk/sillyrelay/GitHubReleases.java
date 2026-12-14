package io.github.mohammedahakimmk.sillyrelay;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class GitHubReleases {
    private static final String REPOSITORY = "mohammedahakimmk-beep/silly-relay";
    private static final String LATEST_API = "https://api.github.com/repos/" + REPOSITORY + "/releases/latest";
    private static final String DOWNLOAD_BASE = "https://github.com/" + REPOSITORY + "/releases/download/";
    private static final String APK_NAME = "Silly-Relay.apk";
    private static final int MAX_RESPONSE_BYTES = 256 * 1024;
    private static final Pattern STABLE_VERSION =
        Pattern.compile("v?(0|[1-9][0-9]{0,8})\\.(0|[1-9][0-9]{0,8})\\.(0|[1-9][0-9]{0,8})");

    static final class Release {
        final String tag;
        final String version;
        final String downloadUrl;

        private Release(String tag, String version, String downloadUrl) {
            this.tag = tag;
            this.version = version;
            this.downloadUrl = downloadUrl;
        }
    }

    private GitHubReleases() {}

    static Release check(String installedVersion) throws IOException, JSONException {
        HttpURLConnection connection = (HttpURLConnection) new URL(LATEST_API).openConnection();
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(5000);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("User-Agent", "Silly-Relay-Android");
        connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new IOException("GitHub release lookup failed.");
            }
            try (InputStream input = connection.getInputStream()) {
                String response = readReleaseJson(input);
                return parseLatest(response, installedVersion);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String readReleaseJson(InputStream input) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (bytes.size() + count > MAX_RESPONSE_BYTES) {
                throw new IOException("GitHub release response exceeded the size limit.");
            }
            bytes.write(buffer, 0, count);
        }
        return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
    }

    static Release parseLatest(String response, String installedVersion) throws JSONException {
        JSONObject release = new JSONObject(response);
        if (release.optBoolean("draft", true) || release.optBoolean("prerelease", true)) {
            throw new JSONException("GitHub did not return a stable release.");
        }
        String tag = release.getString("tag_name");
        if (compareVersions(tag, installedVersion) <= 0) {
            return null;
        }

        JSONArray assets = release.getJSONArray("assets");
        for (int index = 0; index < assets.length(); index++) {
            JSONObject asset = assets.optJSONObject(index);
            if (asset != null && APK_NAME.equals(asset.optString("name"))
                && "uploaded".equals(asset.optString("state"))) {
                Release match = trustedRelease(tag, asset.optString("browser_download_url"));
                if (match != null) {
                    return match;
                }
            }
        }
        throw new JSONException("The newer release does not include a trusted APK.");
    }

    static Release cachedRelease(String tag, String url, String installedVersion) {
        try {
            return compareVersions(tag, installedVersion) > 0 ? trustedRelease(tag, url) : null;
        } catch (JSONException invalidCache) {
            return null;
        }
    }

    private static Release trustedRelease(String tag, String url) {
        if (!STABLE_VERSION.matcher(tag).matches() || !url.equals(DOWNLOAD_BASE + tag + "/" + APK_NAME)) {
            return null;
        }
        return new Release(tag, tag.startsWith("v") ? tag.substring(1) : tag, url);
    }

    static int compareVersions(String first, String second) throws JSONException {
        Matcher firstVersion = STABLE_VERSION.matcher(first);
        Matcher secondVersion = STABLE_VERSION.matcher(second);
        if (!firstVersion.matches() || !secondVersion.matches()) {
            throw new JSONException("Expected stable major.minor.patch versions.");
        }
        for (int index = 1; index <= 3; index++) {
            int order = Integer.compare(
                Integer.parseInt(firstVersion.group(index)), Integer.parseInt(secondVersion.group(index)));
            if (order != 0) {
                return order;
            }
        }
        return 0;
    }
}
