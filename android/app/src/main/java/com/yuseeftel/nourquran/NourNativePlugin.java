package com.yuseeftel.nourquran;

import android.Manifest;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NourNative")
public class NourNativePlugin extends Plugin implements SensorEventListener {
    private static final String PINNED_PRAYER_CHANNEL_ID = "nour_prayer_pinned_bar";
    private static final int PINNED_PRAYER_NOTIFICATION_ID = 999;
    private static final int SCHEDULED_ATHAN_ID_MIN = 1000;
    private static final int SCHEDULED_ATHAN_ID_MAX = 1199;

    private static volatile NourNativePlugin activeInstance;
    private static volatile String pendingNativeAuthUrl = null;

    private SensorManager sensorManager;
    private Sensor accelerometer;
    private boolean flipMonitorActive = false;
    private boolean flipMonitorEnabled = true;
    private long monitorStartedAtMs = 0L;
    private boolean sawNotFaceDown = false;
    private int faceDownSamples = 0;

    private Bitmap cachedLogoBitmap = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        Context ctx = getContext();
        if (ctx != null) {
            sensorManager = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
            if (sensorManager != null) {
                accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            }
        }
        android.app.Activity activity = getActivity();
        if (activity != null) {
            captureAuthIntent(activity.getIntent());
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureAuthIntent(intent);
    }

    private void captureAuthIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if ("nourapp".equalsIgnoreCase(data.getScheme()) && "auth".equalsIgnoreCase(data.getHost())) {
            String urlStr = data.toString();
            pendingNativeAuthUrl = urlStr;
            intent.setData(null);
            JSObject payload = new JSObject();
            payload.put("url", urlStr);
            dispatchEvent("nativeAuthCallback", payload);
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        android.app.Activity activity = getActivity();
        if (activity != null) {
            captureAuthIntent(activity.getIntent());
        }
        if (flipMonitorEnabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Context ctx = getContext();
            if (ctx != null) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    try {
                        android.service.notification.StatusBarNotification[] active = nm.getActiveNotifications();
                        if (active != null) {
                            for (android.service.notification.StatusBarNotification sbn : active) {
                                int id = sbn.getId();
                                if (id >= SCHEDULED_ATHAN_ID_MIN && id <= SCHEDULED_ATHAN_ID_MAX) {
                                    startFlipSensorInternal();
                                    break;
                                }
                            }
                        }
                    } catch (Exception ignored) {
                        // Ignore active notifications check restriction
                    }
                }
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopFlipSensorInternal();
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    private static void dispatchEvent(String eventName, JSObject payload) {
        NourNativePlugin instance = activeInstance;
        if (instance == null) return;
        android.app.Activity activity = instance.getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> instance.notifyListeners(eventName, payload));
        } else {
            instance.notifyListeners(eventName, payload);
        }
    }

    public static void emitMediaAction(String action, Double seekMs) {
        JSObject payload = new JSObject();
        payload.put("action", action);
        if (seekMs != null) {
            payload.put("seekMs", seekMs);
        }
        dispatchEvent("mediaAction", payload);
    }

    public static void emitAthanAction(String action) {
        JSObject payload = new JSObject();
        payload.put("action", action);
        dispatchEvent("athanAction", payload);
    }

    public static void emitPrayerAction(String action) {
        JSObject payload = new JSObject();
        payload.put("action", action);
        dispatchEvent("prayerAction", payload);
    }

    private static void cancelAthanNotificationsOnly(Context context) {
        if (context != null) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                for (int id = SCHEDULED_ATHAN_ID_MIN; id <= SCHEDULED_ATHAN_ID_MAX; id++) {
                    nm.cancel(id);
                }
            }
        }
        NourNativePlugin instance = activeInstance;
        if (instance != null) {
            instance.stopFlipSensorInternal();
        }
    }

    public static void stopRingingAthanStatic(Context context, String reasonAction) {
        cancelAthanNotificationsOnly(context);
        NourAdhanAudioService.stopIfRunning(context);
        emitAthanAction(reasonAction != null ? reasonAction : "stop");
    }

    private Bitmap getNourLogoBitmap(Context ctx) {
        if (cachedLogoBitmap != null && !cachedLogoBitmap.isRecycled()) {
            return cachedLogoBitmap;
        }
        Bitmap bmp = null;
        try (InputStream is = ctx.getAssets().open("public/pwa-192x192.png")) {
            bmp = BitmapFactory.decodeStream(is);
        } catch (Exception ignored) {
            bmp = null;
        }
        if (bmp == null) {
            try {
                bmp = BitmapFactory.decodeResource(ctx.getResources(), R.mipmap.ic_launcher);
            } catch (Exception ignored) {
                bmp = null;
            }
        }
        cachedLogoBitmap = bmp;
        return bmp;
    }

    @PluginMethod
    public void showPinnedPrayerNotification(PluginCall call) {
        String title = call.getString("title", "مواقيت الصلاة");
        String body = call.getString("body", "");
        String subText = call.getString("subText", "");
        String summaryText = call.getString("summaryText", "تطبيق نور");
        String refreshLabel = call.getString("refreshLabel", "تحديث");
        String stopAthanLabel = call.getString("stopAthanLabel", "إيقاف الأذان");
        boolean showStopAthan = Boolean.TRUE.equals(call.getBoolean("showStopAthan", false));

        String headerTitle = call.getString("headerTitle", "نور • مواقيت الصلاة");
        String badgeLabel = call.getString("badgeLabel", "تحديث تلقائي • دون بطارية");
        String city = call.getString("city", subText != null ? subText.replace("📍", "").trim() : "مكة المكرمة");
        String nextTitleLabel = call.getString("nextTitleLabel", "الصلاة القادمة");
        String nextLabel = call.getString("nextLabel", "العصر");
        String nextTimeStr = call.getString("nextTimeStr", "--:--");
        String nextPrayerKey = call.getString("nextPrayerKey", "asr");
        String remainingLabel = call.getString("remainingLabel", "الوقت المتبقي");
        String nowBadgeText = call.getString("nowBadgeText", "الآن");
        boolean isPrayerNow = Boolean.TRUE.equals(call.getBoolean("isPrayerNow", false));

        Number triggerObj = call.getDouble("nextTriggerMs", 0.0);
        long nextTriggerMs = triggerObj != null ? triggerObj.longValue() : 0L;
        Integer progressObj = call.getInt("progressPercent", 50);
        int progressPercent = progressObj != null ? Math.max(0, Math.min(100, progressObj)) : 50;

        String fajrLabel = call.getString("fajrLabel", "الفجر");
        String fajrTime = call.getString("fajrTime", "--:--");
        String dhuhrLabel = call.getString("dhuhrLabel", "الظهر");
        String dhuhrTime = call.getString("dhuhrTime", "--:--");
        String asrLabel = call.getString("asrLabel", "العصر");
        String asrTime = call.getString("asrTime", "--:--");
        String maghribLabel = call.getString("maghribLabel", "المغرب");
        String maghribTime = call.getString("maghribTime", "--:--");
        String ishaLabel = call.getString("ishaLabel", "العشاء");
        String ishaTime = call.getString("ishaTime", "--:--");

        Context ctx = getContext();
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            call.resolve();
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel existing = nm.getNotificationChannel(PINNED_PRAYER_CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    PINNED_PRAYER_CHANNEL_ID,
                    "شريط مواقيت الصلاة المثبت",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("عرض الصلاة القادمة ومواقيت اليوم على شاشة القفل وفي شريط الإشعارات");
                channel.setShowBadge(false);
                channel.setSound(null, null);
                channel.enableVibration(false);
                channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(channel);
            } else {
                existing.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            }
        }

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
            ctx,
            999,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent refreshIntent = new Intent(ctx, NourActionReceiver.class);
        refreshIntent.setAction(NourActionReceiver.ACTION_REFRESH_PRAYER_BAR);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
            ctx,
            997,
            refreshIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(ctx, NourActionReceiver.class);
        stopIntent.setAction(NourActionReceiver.ACTION_STOP_ATHAN);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            ctx,
            996,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        long remainingMs = nextTriggerMs > 0L ? Math.max(0L, nextTriggerMs - System.currentTimeMillis()) : 0L;
        boolean useCountdown = !isPrayerNow && remainingMs > 1000L;
        long chronometerBase = SystemClock.elapsedRealtime() + remainingMs;

        String pkg = ctx.getPackageName();
        RemoteViews collapsedViews = new RemoteViews(pkg, R.layout.notification_prayer_lockscreen_collapsed);
        collapsedViews.setTextViewText(
            R.id.lock_collapsed_title,
            isPrayerNow
                ? (nextTitleLabel + ": " + nextLabel)
                : (nextTitleLabel + ": " + nextLabel + " • " + nextTimeStr)
        );
        collapsedViews.setTextViewText(R.id.lock_collapsed_subtitle, headerTitle + " • " + city);
        if (useCountdown) {
            collapsedViews.setViewVisibility(R.id.lock_collapsed_chronometer, View.VISIBLE);
            collapsedViews.setViewVisibility(R.id.lock_collapsed_now_text, View.GONE);
            collapsedViews.setChronometer(R.id.lock_collapsed_chronometer, chronometerBase, "%s", true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                collapsedViews.setChronometerCountDown(R.id.lock_collapsed_chronometer, true);
            }
        } else {
            collapsedViews.setViewVisibility(R.id.lock_collapsed_chronometer, View.GONE);
            collapsedViews.setViewVisibility(R.id.lock_collapsed_now_text, View.VISIBLE);
            collapsedViews.setTextViewText(R.id.lock_collapsed_now_text, nowBadgeText);
        }

        RemoteViews expandedViews = new RemoteViews(pkg, R.layout.notification_prayer_lockscreen_expanded);
        expandedViews.setTextViewText(R.id.lock_header_title, headerTitle);
        expandedViews.setTextViewText(R.id.lock_header_city, city);
        expandedViews.setTextViewText(R.id.lock_header_badge, badgeLabel);
        expandedViews.setTextViewText(R.id.lock_next_kicker, nextTitleLabel);
        expandedViews.setTextViewText(R.id.lock_next_name, nextLabel);
        expandedViews.setTextViewText(R.id.lock_next_time, nextTimeStr);
        expandedViews.setTextViewText(R.id.lock_remaining_kicker, remainingLabel);
        expandedViews.setProgressBar(R.id.lock_interval_progress, 100, progressPercent, false);

        if (useCountdown) {
            expandedViews.setViewVisibility(R.id.lock_expanded_chronometer, View.VISIBLE);
            expandedViews.setViewVisibility(R.id.lock_expanded_now_text, View.GONE);
            expandedViews.setChronometer(R.id.lock_expanded_chronometer, chronometerBase, "%s", true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                expandedViews.setChronometerCountDown(R.id.lock_expanded_chronometer, true);
            }
        } else {
            expandedViews.setViewVisibility(R.id.lock_expanded_chronometer, View.GONE);
            expandedViews.setViewVisibility(R.id.lock_expanded_now_text, View.VISIBLE);
            expandedViews.setTextViewText(R.id.lock_expanded_now_text, nowBadgeText);
        }

        expandedViews.setTextViewText(R.id.lock_label_fajr, fajrLabel);
        expandedViews.setTextViewText(R.id.lock_time_fajr, fajrTime);
        expandedViews.setTextViewText(R.id.lock_label_dhuhr, dhuhrLabel);
        expandedViews.setTextViewText(R.id.lock_time_dhuhr, dhuhrTime);
        expandedViews.setTextViewText(R.id.lock_label_asr, asrLabel);
        expandedViews.setTextViewText(R.id.lock_time_asr, asrTime);
        expandedViews.setTextViewText(R.id.lock_label_maghrib, maghribLabel);
        expandedViews.setTextViewText(R.id.lock_time_maghrib, maghribTime);
        expandedViews.setTextViewText(R.id.lock_label_isha, ishaLabel);
        expandedViews.setTextViewText(R.id.lock_time_isha, ishaTime);

        String[] keys = new String[] { "fajr", "dhuhr", "asr", "maghrib", "isha" };
        int[] cellIds = new int[] {
            R.id.lock_cell_fajr, R.id.lock_cell_dhuhr, R.id.lock_cell_asr, R.id.lock_cell_maghrib, R.id.lock_cell_isha
        };
        int[] labelIds = new int[] {
            R.id.lock_label_fajr, R.id.lock_label_dhuhr, R.id.lock_label_asr, R.id.lock_label_maghrib, R.id.lock_label_isha
        };
        int[] timeIds = new int[] {
            R.id.lock_time_fajr, R.id.lock_time_dhuhr, R.id.lock_time_asr, R.id.lock_time_maghrib, R.id.lock_time_isha
        };
        int[] dotIds = new int[] {
            R.id.lock_dot_fajr, R.id.lock_dot_dhuhr, R.id.lock_dot_asr, R.id.lock_dot_maghrib, R.id.lock_dot_isha
        };

        int activeIdx = -1;
        for (int i = 0; i < keys.length; i++) {
            if (keys[i].equals(nextPrayerKey)) {
                activeIdx = i;
                break;
            }
        }

        for (int i = 0; i < keys.length; i++) {
            boolean isActive = (i == activeIdx);
            boolean isPassed = (activeIdx > 0 && i < activeIdx);
            applyLockScreenCellState(expandedViews, cellIds[i], labelIds[i], timeIds[i], dotIds[i], isActive, isPassed);
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, PINNED_PRAYER_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_nour)
            .setColor(0xFF6C1530)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(collapsedViews)
            .setCustomBigContentView(expandedViews)
            .setContentIntent(pending)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(android.R.drawable.ic_popup_sync, refreshLabel, refreshPending);

        if (subText != null && !subText.isEmpty()) {
            builder.setSubText(subText);
        } else if (summaryText != null && !summaryText.isEmpty()) {
            builder.setSubText(summaryText);
        }

        Bitmap logo = getNourLogoBitmap(ctx);
        if (logo != null) {
            builder.setLargeIcon(logo);
        }

        if (showStopAthan) {
            builder.addAction(android.R.drawable.ic_lock_silent_mode, stopAthanLabel, stopPending);
        }

        nm.notify(PINNED_PRAYER_NOTIFICATION_ID, builder.build());
        call.resolve();
    }

    private static void applyLockScreenCellState(
        RemoteViews views,
        int cellId,
        int labelId,
        int timeId,
        int dotId,
        boolean isActive,
        boolean isPassed
    ) {
        if (isActive) {
            views.setInt(cellId, "setBackgroundResource", R.drawable.lock_notif_cell_active_bg);
            views.setTextColor(labelId, 0xFFFFD8DF);
            views.setTextColor(timeId, 0xFFFFFFFF);
            views.setTextViewText(dotId, "●");
            views.setTextColor(dotId, 0xFFAEEEEB);
        } else if (isPassed) {
            views.setInt(cellId, "setBackgroundResource", R.drawable.lock_notif_cell_passed_bg);
            views.setTextColor(labelId, 0xFF887275);
            views.setTextColor(timeId, 0xFF554245);
            views.setTextViewText(dotId, "✓");
            views.setTextColor(dotId, 0xFF276866);
        } else {
            views.setInt(cellId, "setBackgroundResource", R.drawable.lock_notif_cell_bg);
            views.setTextColor(labelId, 0xFF554245);
            views.setTextColor(timeId, 0xFF1C1B1C);
            views.setTextViewText(dotId, "•");
            views.setTextColor(dotId, 0xFFDBC0C3);
        }
    }

    @PluginMethod
    public void clearPinnedPrayerNotification(PluginCall call) {
        Context ctx = getContext();
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(PINNED_PRAYER_NOTIFICATION_ID);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopNativeAthanNotification(PluginCall call) {
        cancelAthanNotificationsOnly(getContext());
        call.resolve();
    }

    @PluginMethod
    public void setAthanFlipMonitor(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        flipMonitorEnabled = enabled;

        if (active && enabled) {
            startFlipSensorInternal();
        } else {
            stopFlipSensorInternal();
        }
        call.resolve();
    }

    private void startFlipSensorInternal() {
        if (sensorManager == null || accelerometer == null || !flipMonitorEnabled) return;
        monitorStartedAtMs = System.currentTimeMillis();
        sawNotFaceDown = false;
        faceDownSamples = 0;
        if (flipMonitorActive) return;
        try {
            flipMonitorActive = sensorManager.registerListener(
                this,
                accelerometer,
                SensorManager.SENSOR_DELAY_GAME
            );
        } catch (Exception ignored) {
            flipMonitorActive = false;
        }
    }

    private void stopFlipSensorInternal() {
        if (sensorManager != null && flipMonitorActive) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {
                // Ignore sensor unregister errors
            }
        }
        flipMonitorActive = false;
        sawNotFaceDown = false;
        faceDownSamples = 0;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!flipMonitorActive || !flipMonitorEnabled || event == null || event.values == null || event.values.length < 3) {
            return;
        }

        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];

        // Observe initial non-face-down orientation immediately so fast flips are never missed
        if (z > -1.5f) {
            sawNotFaceDown = true;
            faceDownSamples = 0;
            return;
        }

        if (System.currentTimeMillis() - monitorStartedAtMs < 300L) {
            return;
        }

        if (sawNotFaceDown && z < -6.8f && Math.abs(x) < 6.0f && Math.abs(y) < 6.0f) {
            faceDownSamples++;
            if (faceDownSamples >= 2) {
                stopRingingAthanStatic(getContext(), "stop_flip");
            }
        } else {
            faceDownSamples = 0;
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // No action required
    }

    @PluginMethod
    public void syncMediaPlayback(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        boolean canSkip = Boolean.TRUE.equals(call.getBoolean("canSkip", true));
        String title = call.getString("title", "نور");
        String subtitle = call.getString("subtitle", "التلاوة القرآنية");
        String album = call.getString("album", "نور — رفيق القرآن");
        String artworkPath = call.getString("artworkPath", "");
        Number posObj = call.getDouble("positionMs", 0.0);
        Number durObj = call.getDouble("durationMs", 0.0);
        long positionMs = posObj != null ? Math.max(0L, posObj.longValue()) : 0L;
        long durationMs = durObj != null ? Math.max(0L, durObj.longValue()) : 0L;

        Context ctx = getContext();
        Intent serviceIntent = new Intent(ctx, NourMediaService.class);
        if (!active) {
            ctx.stopService(serviceIntent);
            call.resolve();
            return;
        }

        serviceIntent.setAction(NourMediaService.ACTION_UPDATE);
        serviceIntent.putExtra(NourMediaService.EXTRA_PLAYING, playing);
        serviceIntent.putExtra(NourMediaService.EXTRA_CAN_SKIP, canSkip);
        serviceIntent.putExtra(NourMediaService.EXTRA_TITLE, title);
        serviceIntent.putExtra(NourMediaService.EXTRA_SUBTITLE, subtitle);
        serviceIntent.putExtra(NourMediaService.EXTRA_ALBUM, album);
        serviceIntent.putExtra(NourMediaService.EXTRA_ARTWORK, artworkPath);
        serviceIntent.putExtra(NourMediaService.EXTRA_POSITION_MS, positionMs);
        serviceIntent.putExtra(NourMediaService.EXTRA_DURATION_MS, durationMs);

        try {
            if (playing) {
                ContextCompat.startForegroundService(ctx, serviceIntent);
            } else {
                ctx.startService(serviceIntent);
            }
        } catch (Exception ignored) {
            // Ignore foreground start restriction when app is already closed
        }
        call.resolve();
    }

    @PluginMethod
    public void updatePrayerWidget(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            SharedPreferences prefs = ctx.getSharedPreferences(
                NourPrayerWidgetProvider.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            prefs.edit()
                .putString("title", call.getString("title", "نور · مواقيت الصلاة"))
                .putString("city", call.getString("city", "مكة المكرمة"))
                .putString("nextPill", call.getString("nextPill", "القادمة: الفجر"))
                .putString("nextKey", call.getString("nextKey", ""))
                .putString("fajrLabel", call.getString("fajrLabel", "الفجر"))
                .putString("fajrTime", call.getString("fajrTime", "--:--"))
                .putString("dhuhrLabel", call.getString("dhuhrLabel", "الظهر"))
                .putString("dhuhrTime", call.getString("dhuhrTime", "--:--"))
                .putString("asrLabel", call.getString("asrLabel", "العصر"))
                .putString("asrTime", call.getString("asrTime", "--:--"))
                .putString("maghribLabel", call.getString("maghribLabel", "المغرب"))
                .putString("maghribTime", call.getString("maghribTime", "--:--"))
                .putString("ishaLabel", call.getString("ishaLabel", "العشاء"))
                .putString("ishaTime", call.getString("ishaTime", "--:--"))
                .apply();
            NourPrayerWidgetProvider.updateAllWidgets(ctx);
        }
        call.resolve();
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || (!rawUrl.startsWith("https://") && !rawUrl.startsWith("http://"))) {
            call.reject("Invalid external URL");
            return;
        }
        try {
            Uri uri = Uri.parse(rawUrl);
            Intent viewIntent = new Intent(Intent.ACTION_VIEW, uri);
            viewIntent.addCategory(Intent.CATEGORY_BROWSABLE);
            viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Context ctx = getActivity() != null ? getActivity() : getContext();
            if (ctx == null) {
                call.reject("Android context unavailable");
                return;
            }
            // Bypass Android App Links for our own domain by explicitly targeting an external browser
            PackageManager pm = ctx.getPackageManager();
            String myPkg = ctx.getPackageName();
            if (pm != null) {
                Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"));
                probe.addCategory(Intent.CATEGORY_BROWSABLE);
                List<ResolveInfo> browsers = pm.queryIntentActivities(probe, PackageManager.MATCH_ALL);
                String chosenPkg = null;
                String[] preferredBrowsers = new String[] {
                    "com.android.chrome",
                    "com.chrome.beta",
                    "com.sec.android.app.sbrowser",
                    "com.microsoft.emmx",
                    "org.mozilla.firefox",
                    "com.opera.browser",
                    "com.brave.browser"
                };
                if (browsers != null) {
                    for (String pref : preferredBrowsers) {
                        for (ResolveInfo info : browsers) {
                            if (info.activityInfo != null && pref.equals(info.activityInfo.packageName) && !myPkg.equals(pref)) {
                                chosenPkg = pref;
                                break;
                            }
                        }
                        if (chosenPkg != null) break;
                    }
                    if (chosenPkg == null) {
                        for (ResolveInfo info : browsers) {
                            if (info.activityInfo != null && !myPkg.equals(info.activityInfo.packageName)) {
                                chosenPkg = info.activityInfo.packageName;
                                break;
                            }
                        }
                    }
                }
                if (chosenPkg != null) {
                    viewIntent.setPackage(chosenPkg);
                }
            }
            ctx.startActivity(viewIntent);
            call.resolve();
        } catch (ActivityNotFoundException ex) {
            call.reject("No browser found on device", ex);
        } catch (Exception ex) {
            call.reject("Failed to open external browser", ex);
        }
    }

    @PluginMethod
    public void consumePendingAuthCallback(PluginCall call) {
        String pending = pendingNativeAuthUrl;
        pendingNativeAuthUrl = null;
        JSObject ret = new JSObject();
        ret.put("url", pending);
        call.resolve(ret);
    }

    @PluginMethod
    public void canDrawOverlays(PluginCall call) {
        Context ctx = getContext();
        boolean granted = ctx != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx));
        boolean fullScreenGranted = true;
        if (ctx != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                fullScreenGranted = nm.canUseFullScreenIntent();
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("canUseFullScreenIntent", fullScreenGranted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
            try {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } catch (Exception ex) {
                call.reject("Unable to open overlay settings", ex);
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void requestFullScreenIntentPermission(PluginCall call) {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            try {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } catch (Exception ex) {
                call.reject("Unable to open full-screen intent settings", ex);
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleAdhanOverlays(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject ret = new JSObject();
            ret.put("scheduled", 0);
            call.resolve(ret);
            return;
        }
        String alarmsJson = call.getString("alarmsJson", "[]");
        boolean flipEnabled = Boolean.TRUE.equals(call.getBoolean("flipEnabled", true));
        int scheduled = NourAdhanAlarmReceiver.scheduleAlarmsFromJson(ctx, alarmsJson, flipEnabled);
        JSObject ret = new JSObject();
        ret.put("scheduled", scheduled);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAdhanOverlays(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            NourAdhanAlarmReceiver.cancelAllScheduledAlarms(ctx);
        }
        call.resolve();
    }

    private static final ExecutorService AUDIO_IO_EXECUTOR = Executors.newSingleThreadExecutor();

    public static String sanitizeAudioSlotKey(String raw) {
        if (raw == null) return "";
        String clean = raw.replaceAll("[^a-zA-Z0-9_-]", "");
        if (clean.length() > 40) clean = clean.substring(0, 40);
        return clean;
    }

    public static File getCustomPrayerAudioFile(Context ctx, String slotKey) {
        if (ctx == null) return null;
        String safeSlot = sanitizeAudioSlotKey(slotKey);
        if (safeSlot.isEmpty()) return null;
        File dir = new File(ctx.getFilesDir(), "nour_prayer_audio");
        return new File(dir, safeSlot + ".audio");
    }

    @PluginMethod
    public void savePrayerAudioFile(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }
        String slotKey = sanitizeAudioSlotKey(call.getString("slotKey", ""));
        if (slotKey.isEmpty()) {
            call.reject("Invalid prayer audio slot key");
            return;
        }
        String base64Data = call.getString("base64Data", "");
        String downloadUrl = call.getString("downloadUrl", "");
        File destFile = getCustomPrayerAudioFile(ctx, slotKey);
        if (destFile == null) {
            call.reject("Unable to resolve local destination");
            return;
        }

        AUDIO_IO_EXECUTOR.execute(() -> {
            try {
                File parent = destFile.getParentFile();
                if (parent != null && !parent.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    parent.mkdirs();
                }

                byte[] audioBytes = null;
                if (base64Data != null && !base64Data.isEmpty()) {
                    String cleanBase64 = base64Data;
                    int commaIdx = cleanBase64.indexOf(',');
                    if (cleanBase64.startsWith("data:") && commaIdx >= 0 && commaIdx + 1 < cleanBase64.length()) {
                        cleanBase64 = cleanBase64.substring(commaIdx + 1);
                    }
                    audioBytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                } else if (downloadUrl != null && downloadUrl.startsWith("https://")) {
                    HttpURLConnection conn = (HttpURLConnection) new URL(downloadUrl).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setInstanceFollowRedirects(true);
                    int status = conn.getResponseCode();
                    if (status < 200 || status >= 300) {
                        conn.disconnect();
                        call.reject("Audio download HTTP error: " + status);
                        return;
                    }
                    try (InputStream is = conn.getInputStream();
                         ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192];
                        int read;
                        int total = 0;
                        while ((read = is.read(buf)) != -1) {
                            total += read;
                            if (total > 15 * 1024 * 1024) {
                                call.reject("Audio file exceeds 15MB offline limit");
                                conn.disconnect();
                                return;
                            }
                            baos.write(buf, 0, read);
                        }
                        audioBytes = baos.toByteArray();
                    } finally {
                        conn.disconnect();
                    }
                }

                if (audioBytes == null || audioBytes.length == 0) {
                    call.reject("No audio payload provided");
                    return;
                }

                File tempFile = new File(destFile.getParentFile(), destFile.getName() + ".tmp");
                try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                    fos.write(audioBytes);
                    fos.flush();
                }
                if (destFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    destFile.delete();
                }
                if (!tempFile.renameTo(destFile)) {
                    try (FileOutputStream fos = new FileOutputStream(destFile)) {
                        fos.write(audioBytes);
                        fos.flush();
                    }
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                }

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("path", destFile.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception ex) {
                call.reject("Failed saving offline prayer audio", ex);
            }
        });
    }

    @PluginMethod
    public void clearPrayerAudioFile(PluginCall call) {
        Context ctx = getContext();
        String slotKey = sanitizeAudioSlotKey(call.getString("slotKey", ""));
        boolean cleared = false;
        if (ctx != null && !slotKey.isEmpty()) {
            File target = getCustomPrayerAudioFile(ctx, slotKey);
            if (target != null && target.exists()) {
                cleared = target.delete();
            }
        }
        JSObject ret = new JSObject();
        ret.put("cleared", cleared);
        call.resolve(ret);
    }

    @PluginMethod
    public void testAdhanOverlay(PluginCall call) {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }
        String title = call.getString("title", "حان الآن موعد أذان الفجر");
        String timeStr = call.getString("timeStr", "");
        String city = call.getString("city", "مكة المكرمة");
        String dua = call.getString("dua", "اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ وَالصَّلَاةِ الْقَائِمَةِ آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ");
        String soundKey = call.getString("soundKey", "athan_makkah");
        String customSlotKey = sanitizeAudioSlotKey(call.getString("customSlotKey", ""));
        boolean flipEnabled = Boolean.TRUE.equals(call.getBoolean("flipEnabled", true));

        Intent serviceIntent = new Intent(ctx, NourAdhanAudioService.class);
        serviceIntent.setAction(NourAdhanAudioService.ACTION_START);
        serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
        serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
        serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
        serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
        serviceIntent.putExtra(NourAdhanAudioService.EXTRA_SOUND_KEY, soundKey);
        serviceIntent.putExtra(NourAdhanAudioService.EXTRA_CUSTOM_SLOT_KEY, customSlotKey);
        serviceIntent.putExtra(NourAdhanAudioService.EXTRA_IS_PREP_REMINDER, false);
        serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);
        try {
            ContextCompat.startForegroundService(ctx, serviceIntent);
        } catch (Exception ignored) {
            // Fallback to direct overlay launch
        }

        NourAdhanAlarmReceiver.launchOverlayActivity(ctx, title, timeStr, city, dua, soundKey, flipEnabled);
        call.resolve();
    }

    @PluginMethod
    public void stopAdhanOverlay(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            NourAdhanAudioService.stopServiceAndSilence(ctx);
        }
        call.resolve();
    }

    @PluginMethod
    public void downloadAudioToDevice(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || (!rawUrl.startsWith("https://") && !rawUrl.startsWith("http://"))) {
            call.reject("Invalid audio URL");
            return;
        }
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }
        DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) {
            call.reject("DownloadManager unavailable");
            return;
        }

        String rawName = call.getString("fileName", "nour_surah.mp3");
        String cleanName = (rawName != null ? rawName : "nour_surah.mp3")
            .replaceAll("[\\\\/:*?\"<>|\\x00-\\x1F]", "_")
            .trim();
        if (cleanName.isEmpty()) {
            cleanName = "nour_surah.mp3";
        }
        if (!cleanName.toLowerCase().endsWith(".mp3")) {
            cleanName = cleanName + ".mp3";
        }

        String title = call.getString("title", cleanName);
        String subtitle = call.getString("subtitle", "تطبيق نور — القرآن الكريم");

        try {
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(rawUrl));
            req.setTitle(title != null && !title.isEmpty() ? title : cleanName);
            req.setDescription(subtitle != null && !subtitle.isEmpty() ? subtitle : "نور — رفيق القرآن");
            req.setMimeType("audio/mpeg");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Nour/" + cleanName);
            } else if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Nour/" + cleanName);
            } else {
                req.setDestinationInExternalFilesDir(ctx, Environment.DIRECTORY_DOWNLOADS, cleanName);
            }

            long downloadId = dm.enqueue(req);
            JSObject ret = new JSObject();
            ret.put("queued", true);
            ret.put("downloadId", downloadId);
            ret.put("fileName", cleanName);
            ret.put("folder", "Downloads/Nour");
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to enqueue audio download", ex);
        }
    }
}
