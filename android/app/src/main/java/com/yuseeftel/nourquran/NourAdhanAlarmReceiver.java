package com.yuseeftel.nourquran;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.PowerManager;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

public class NourAdhanAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_FIRE_ADHAN_OVERLAY = "com.yuseeftel.nourquran.ACTION_FIRE_ADHAN_OVERLAY";
    private static final String PREFS_NAME = "nour_adhan_overlay_prefs";
    private static final String KEY_ALARMS_JSON = "alarms_json";
    private static final String KEY_FLIP_ENABLED = "flip_enabled";
    private static final int ALARM_REQUEST_BASE = 4100;
    private static final int MAX_ALARM_SLOTS = 120;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        if (ACTION_FIRE_ADHAN_OVERLAY.equals(action)) {
            String title = intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_TITLE);
            String timeStr = intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_TIME);
            String city = intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_CITY);
            String dua = intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_DUA);
            String soundKey = intent.getStringExtra(NourAdhanAudioService.EXTRA_SOUND_KEY);
            String customSlotKey = intent.getStringExtra(NourAdhanAudioService.EXTRA_CUSTOM_SLOT_KEY);
            boolean isPrepReminder = intent.getBooleanExtra(NourAdhanAudioService.EXTRA_IS_PREP_REMINDER, false);
            boolean flipEnabled = intent.getBooleanExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, true);

            if (!isPrepReminder) {
                wakeScreenBriefly(context);
            }

            Intent serviceIntent = new Intent(context, NourAdhanAudioService.class);
            serviceIntent.setAction(NourAdhanAudioService.ACTION_START);
            serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
            serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
            serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
            serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
            serviceIntent.putExtra(NourAdhanAudioService.EXTRA_SOUND_KEY, soundKey);
            serviceIntent.putExtra(NourAdhanAudioService.EXTRA_CUSTOM_SLOT_KEY, customSlotKey);
            serviceIntent.putExtra(NourAdhanAudioService.EXTRA_IS_PREP_REMINDER, isPrepReminder);
            serviceIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);
            try {
                ContextCompat.startForegroundService(context, serviceIntent);
            } catch (Exception ignored) {
                // Fallback to direct overlay launch below
            }

            if (!isPrepReminder) {
                launchOverlayActivity(context, title, timeStr, city, dua, soundKey, flipEnabled);
            }
            return;
        }

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            || AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String storedJson = prefs.getString(KEY_ALARMS_JSON, "[]");
            boolean flipEnabled = prefs.getBoolean(KEY_FLIP_ENABLED, true);
            scheduleAlarmsFromJson(context, storedJson, flipEnabled);
        }
    }

    @SuppressWarnings("deprecation")
    private static void wakeScreenBriefly(Context context) {
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                        | PowerManager.ACQUIRE_CAUSES_WAKEUP
                        | PowerManager.ON_AFTER_RELEASE,
                    "NourQuran:AdhanWakeScreen"
                );
                wl.setReferenceCounted(false);
                wl.acquire(10_000L);
            }
        } catch (Exception ignored) {
            // Ignore wake lock fallback
        }
    }

    public static void launchOverlayActivity(
        Context context,
        String title,
        String timeStr,
        String city,
        String dua,
        boolean flipEnabled
    ) {
        launchOverlayActivity(context, title, timeStr, city, dua, "athan_makkah", flipEnabled);
    }

    public static void launchOverlayActivity(
        Context context,
        String title,
        String timeStr,
        String city,
        String dua,
        String soundKey,
        boolean flipEnabled
    ) {
        if (context == null) return;
        try {
            Intent overlayIntent = new Intent(context, NourAdhanOverlayActivity.class);
            overlayIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
            overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
            overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
            overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
            overlayIntent.putExtra(NourAdhanAudioService.EXTRA_SOUND_KEY, soundKey);
            overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);
            context.startActivity(overlayIntent);
        } catch (Exception ignored) {
            // If OS blocks background activity launch, full-screen notification in NourAdhanAudioService handles it
        }
    }

    private static final int SNOOZE_REQUEST_CODE = 4299;

    public static void scheduleSnoozeAlarm(
        Context context,
        String title,
        String timeStr,
        String city,
        String dua,
        String soundKey,
        boolean flipEnabled,
        long delayMs
    ) {
        if (context == null) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        long triggerAtMs = System.currentTimeMillis() + Math.max(15_000L, delayMs);

        Intent fireIntent = new Intent(context, NourAdhanAlarmReceiver.class);
        fireIntent.setAction(ACTION_FIRE_ADHAN_OVERLAY);
        fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
        fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
        fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
        fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
        fireIntent.putExtra(NourAdhanAudioService.EXTRA_SOUND_KEY, soundKey);
        fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);

        PendingIntent firePending = PendingIntent.getBroadcast(
            context,
            SNOOZE_REQUEST_CODE,
            fireIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent showIntent = new Intent(context, NourAdhanOverlayActivity.class);
        showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
        showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
        showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
        showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
        showIntent.putExtra(NourAdhanAudioService.EXTRA_SOUND_KEY, soundKey);
        showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);
        PendingIntent showPending = PendingIntent.getActivity(
            context,
            SNOOZE_REQUEST_CODE + 1,
            showIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        try {
            AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showPending);
            am.setAlarmClock(info, firePending);
        } catch (SecurityException secEx) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, firePending);
            }
        }
    }

    public static void cancelAllScheduledAlarms(Context context) {
        if (context == null) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            for (int i = 0; i < MAX_ALARM_SLOTS; i++) {
                Intent intent = new Intent(context, NourAdhanAlarmReceiver.class);
                intent.setAction(ACTION_FIRE_ADHAN_OVERLAY);
                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    ALARM_REQUEST_BASE + i,
                    intent,
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                );
                if (pi != null) {
                    am.cancel(pi);
                    pi.cancel();
                }
            }
            Intent snoozeIntent = new Intent(context, NourAdhanAlarmReceiver.class);
            snoozeIntent.setAction(ACTION_FIRE_ADHAN_OVERLAY);
            PendingIntent snoozePi = PendingIntent.getBroadcast(
                context,
                SNOOZE_REQUEST_CODE,
                snoozeIntent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (snoozePi != null) {
                am.cancel(snoozePi);
                snoozePi.cancel();
            }
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_ALARMS_JSON, "[]").apply();
    }

    public static int scheduleAlarmsFromJson(Context context, String alarmsJson, boolean flipEnabled) {
        if (context == null) return 0;
        cancelAllScheduledAlarms(context);

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_ALARMS_JSON, alarmsJson != null ? alarmsJson : "[]")
            .putBoolean(KEY_FLIP_ENABLED, flipEnabled)
            .apply();

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null || alarmsJson == null || alarmsJson.isEmpty()) return 0;

        int scheduled = 0;
        long nowMs = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(alarmsJson);
            int limit = Math.min(arr.length(), MAX_ALARM_SLOTS);
            for (int i = 0; i < limit; i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                long triggerAtMs = obj.optLong("triggerAtMs", 0L);
                if (triggerAtMs <= nowMs + 3000L) continue;

                String title = obj.optString("title", "حان الآن موعد الصلاة");
                String timeStr = obj.optString("timeStr", "");
                String city = obj.optString("city", "نور");
                String dua = obj.optString("dua", "");
                String soundKey = obj.optString("soundKey", "athan_makkah");
                String customSlotKey = obj.optString("customSlotKey", "");
                boolean isPrepReminder = obj.optBoolean("isPrepReminder", false);

                Intent fireIntent = new Intent(context, NourAdhanAlarmReceiver.class);
                fireIntent.setAction(ACTION_FIRE_ADHAN_OVERLAY);
                fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
                fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
                fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
                fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
                fireIntent.putExtra(NourAdhanAudioService.EXTRA_SOUND_KEY, soundKey);
                fireIntent.putExtra(NourAdhanAudioService.EXTRA_CUSTOM_SLOT_KEY, customSlotKey);
                fireIntent.putExtra(NourAdhanAudioService.EXTRA_IS_PREP_REMINDER, isPrepReminder);
                fireIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);

                PendingIntent firePending = PendingIntent.getBroadcast(
                    context,
                    ALARM_REQUEST_BASE + i,
                    fireIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                Intent showIntent = isPrepReminder
                    ? new Intent(context, MainActivity.class)
                    : new Intent(context, NourAdhanOverlayActivity.class);
                if (!isPrepReminder) {
                    showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
                    showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
                    showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
                    showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
                    showIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flipEnabled);
                }
                PendingIntent showPending = PendingIntent.getActivity(
                    context,
                    ALARM_REQUEST_BASE + 200 + i,
                    showIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                try {
                    AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showPending);
                    am.setAlarmClock(info, firePending);
                    scheduled++;
                } catch (SecurityException secEx) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, firePending);
                        scheduled++;
                    }
                }
            }
        } catch (Exception ignored) {
            return scheduled;
        }
        return scheduled;
    }
}
