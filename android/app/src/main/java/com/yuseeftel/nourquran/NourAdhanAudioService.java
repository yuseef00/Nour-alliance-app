package com.yuseeftel.nourquran;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import java.io.File;

public class NourAdhanAudioService extends Service implements SensorEventListener {
    public static final String CHANNEL_ID = "nour_adhan_overlay_alarm";
    public static final String CHANNEL_ID_PREP = "nour_prayer_prep_custom";
    public static final int NOTIFICATION_ID = 995;
    public static final int NOTIFICATION_ID_PREP = 994;

    public static final String ACTION_START = "com.yuseeftel.nourquran.ADHAN_OVERLAY_START";
    public static final String ACTION_STOP = "com.yuseeftel.nourquran.ADHAN_OVERLAY_STOP";
    public static final String ACTION_TOGGLE_MUTE = "com.yuseeftel.nourquran.ADHAN_OVERLAY_TOGGLE_MUTE";
    public static final String EXTRA_SOUND_KEY = "extra_sound_key";
    public static final String EXTRA_CUSTOM_SLOT_KEY = "extra_custom_slot_key";
    public static final String EXTRA_IS_PREP_REMINDER = "extra_is_prep_reminder";

    private static volatile boolean currentMuted = false;

    private MediaPlayer mediaPlayer;
    private AudioManager audioManager;
    private AudioFocusRequest activeAudioFocusRequest;
    private boolean hasAudioFocus = false;
    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {};
    private PowerManager.WakeLock wakeLock;
    private SensorManager sensorManager;
    private Sensor accelerometer;
    private boolean flipListenerRegistered = false;
    private boolean flipEnabled = true;
    private boolean activeIsPrepReminder = false;
    private long startedAtMs = 0L;
    private boolean sawNotFaceDown = false;
    private int faceDownSamples = 0;

    public static boolean isMuted() {
        return currentMuted;
    }

    public static void toggleMute(Context context) {
        if (context == null) return;
        currentMuted = !currentMuted;
        try {
            Intent muteIntent = new Intent(context, NourAdhanAudioService.class);
            muteIntent.setAction(ACTION_TOGGLE_MUTE);
            context.startService(muteIntent);
        } catch (Exception ignored) {
            // Ignore if service already stopped
        }
        NourAdhanOverlayActivity.syncMuteStateIfActive(currentMuted);
    }

    public static void stopServiceAndSilence(Context context) {
        if (context == null) return;
        try {
            Intent stopIntent = new Intent(context, NourAdhanAudioService.class);
            stopIntent.setAction(ACTION_STOP);
            context.stopService(stopIntent);
        } catch (Exception ignored) {
            // Ignore stop error if not running
        }
        NourAdhanOverlayActivity.finishIfActive();
        NourNativePlugin.stopRingingAthanStatic(context, "stop");
    }

    public static void stopIfRunning(Context context) {
        if (context == null) return;
        try {
            Intent stopIntent = new Intent(context, NourAdhanAudioService.class);
            context.stopService(stopIntent);
        } catch (Exception ignored) {
            // Ignore stop error if not running
        }
        NourAdhanOverlayActivity.finishIfActive();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            currentMuted = false;
            stopAllAndSelf("stop");
            return START_NOT_STICKY;
        }
        if (intent != null && ACTION_TOGGLE_MUTE.equals(intent.getAction())) {
            applyMuteVolume();
            NourAdhanOverlayActivity.syncMuteStateIfActive(currentMuted);
            return START_NOT_STICKY;
        }
        currentMuted = false;

        String title = intent != null ? intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_TITLE) : null;
        String timeStr = intent != null ? intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_TIME) : null;
        String city = intent != null ? intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_CITY) : null;
        String dua = intent != null ? intent.getStringExtra(NourAdhanOverlayActivity.EXTRA_DUA) : null;
        String soundKey = intent != null ? intent.getStringExtra(EXTRA_SOUND_KEY) : "athan_makkah";
        String customSlotKey = intent != null ? intent.getStringExtra(EXTRA_CUSTOM_SLOT_KEY) : "";
        boolean isPrepReminder = intent != null && intent.getBooleanExtra(EXTRA_IS_PREP_REMINDER, false);
        flipEnabled = intent == null || intent.getBooleanExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, true);
        activeIsPrepReminder = isPrepReminder;

        if (title == null || title.isEmpty()) {
            title = isPrepReminder ? "تجهزوا للصلاة يا عباد الله" : "حان الآن موعد الصلاة";
        }
        if (city == null || city.isEmpty()) {
            city = "نور — مواقيت الصلاة";
        }

        int notifId = isPrepReminder ? NOTIFICATION_ID_PREP : NOTIFICATION_ID;
        Notification notif = isPrepReminder
            ? buildPrepReminderNotification(title, timeStr, city, dua)
            : buildAlarmNotification(title, timeStr, city, dua, flipEnabled);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(
                    this,
                    notifId,
                    notif,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
            } else {
                startForeground(notifId, notif);
            }
        } catch (Exception e) {
            try {
                startForeground(notifId, notif);
            } catch (Exception ignored) {
                // Ignore if OS denies foreground transition
            }
        }

        acquireWakeLock();
        startAdhanPlayback(soundKey, customSlotKey, isPrepReminder);
        if (flipEnabled && !isPrepReminder) {
            startFlipMonitor();
        } else {
            stopFlipMonitor();
        }
        return START_NOT_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing == null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "منبه شاشة الأذان",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("عرض شاشة الأذان فوق التطبيقات وتشغيل الصوت على قناة المنبه");
            ch.setSound(null, null);
            ch.enableVibration(true);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        NotificationChannel existingPrep = nm.getNotificationChannel(CHANNEL_ID_PREP);
        if (existingPrep == null) {
            NotificationChannel prepCh = new NotificationChannel(
                CHANNEL_ID_PREP,
                "تذكير الاستعداد المخصص للصلاة",
                NotificationManager.IMPORTANCE_HIGH
            );
            prepCh.setDescription("تشغيل الصوت المخصص لكل صلاة قبل موعدها بدون إنترنت");
            prepCh.setSound(null, null);
            prepCh.enableVibration(true);
            prepCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(prepCh);
        }
    }

    private Notification buildAlarmNotification(
        String title,
        String timeStr,
        String city,
        String dua,
        boolean flip
    ) {
        Intent overlayIntent = new Intent(this, NourAdhanOverlayActivity.class);
        overlayIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TITLE, title);
        overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_TIME, timeStr);
        overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_CITY, city);
        overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_DUA, dua);
        overlayIntent.putExtra(NourAdhanOverlayActivity.EXTRA_FLIP_ENABLED, flip);

        PendingIntent fullScreenPending = PendingIntent.getActivity(
            this,
            9951,
            overlayIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, NourAdhanAudioService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
            this,
            9952,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String sub = timeStr != null && !timeStr.isEmpty() ? timeStr + " · " + city : city;

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_nour)
            .setColor(0xFF0F6B4F)
            .setContentTitle(title)
            .setContentText(sub)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setSilent(true)
            .setContentIntent(fullScreenPending)
            .setFullScreenIntent(fullScreenPending, true)
            .addAction(android.R.drawable.ic_lock_silent_mode, "إيقاف الأذان", stopPending)
            .build();
    }

    private Notification buildPrepReminderNotification(
        String title,
        String timeStr,
        String city,
        String dua
    ) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPending = PendingIntent.getActivity(
            this,
            9941,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, NourAdhanAudioService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
            this,
            9942,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String sub = timeStr != null && !timeStr.isEmpty() ? timeStr + " · " + city : city;
        String bigBody = dua != null && !dua.isEmpty() ? sub + "\n" + dua : sub;

        return new NotificationCompat.Builder(this, CHANNEL_ID_PREP)
            .setSmallIcon(R.drawable.ic_stat_nour)
            .setColor(0xFF276866)
            .setContentTitle(title)
            .setContentText(sub)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(bigBody))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(false)
            .setAutoCancel(true)
            .setSilent(true)
            .setContentIntent(contentPending)
            .addAction(android.R.drawable.ic_lock_silent_mode, "إيقاف الصوت", stopPending)
            .build();
    }

    private void startAdhanPlayback(String soundKey, String customSlotKey, boolean isPrepReminder) {
        releasePlayer();
        boolean hasCustomSlot = customSlotKey != null && !customSlotKey.isEmpty();
        if (!isPrepReminder && ("silent".equals(soundKey) || ("chime".equals(soundKey) && !hasCustomSlot))) {
            stopPlaybackOnly();
            return;
        }

        AudioAttributes audioAttrs = new AudioAttributes.Builder()
            .setUsage(isPrepReminder ? AudioAttributes.USAGE_NOTIFICATION_EVENT : AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
        requestTransientAudioFocus(audioAttrs);

        File customFile = NourNativePlugin.getCustomPrayerAudioFile(this, customSlotKey);
        if (customFile != null && customFile.exists() && customFile.length() > 0L) {
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(audioAttrs);
                mp.setDataSource(customFile.getAbsolutePath());
                mp.prepare();
                mediaPlayer = mp;
                applyMuteVolume();
                mp.setOnCompletionListener(player -> stopPlaybackOnly());
                mp.setOnErrorListener((player, what, extra) -> {
                    stopPlaybackOnly();
                    return true;
                });
                mp.start();
                return;
            } catch (Exception ignored) {
                releasePlayer();
            }
        }

        int resId = isPrepReminder
            ? R.raw.prep_prayer
            : (("athan_madinah".equals(soundKey) || "athan_fajr".equals(soundKey))
                ? R.raw.azan_madinah
                : R.raw.azan_makkah);
        try {
            MediaPlayer mp = MediaPlayer.create(this, resId, audioAttrs, 0);
            if (mp == null) {
                stopPlaybackOnly();
                return;
            }
            mediaPlayer = mp;
            applyMuteVolume();
            mp.setOnCompletionListener(player -> stopPlaybackOnly());
            mp.setOnErrorListener((player, what, extra) -> {
                stopPlaybackOnly();
                return true;
            });
            mp.start();
        } catch (Exception ignored) {
            releasePlayer();
            stopPlaybackOnly();
        }
    }

    private void applyMuteVolume() {
        if (mediaPlayer != null) {
            try {
                float vol = currentMuted ? 0f : 1f;
                mediaPlayer.setVolume(vol, vol);
            } catch (Exception ignored) {
                // Ignore volume adjust failure on released player
            }
        }
    }

    private void stopPlaybackOnly() {
        releasePlayer();
        stopFlipMonitor();
        releaseWakeLock();
        if (activeIsPrepReminder) {
            stopForeground(STOP_FOREGROUND_DETACH);
        } else {
            stopForeground(STOP_FOREGROUND_REMOVE);
        }
        stopSelf();
    }

    private void stopAllAndSelf(String reason) {
        releasePlayer();
        stopFlipMonitor();
        releaseWakeLock();
        NourAdhanOverlayActivity.finishIfActive();
        NourNativePlugin.emitAthanAction(reason);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void acquireWakeLock() {
        releaseWakeLock();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NourQuran:AdhanAudioLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(360_000L);
            }
        } catch (Exception ignored) {
            wakeLock = null;
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null) {
            try {
                if (wakeLock.isHeld()) {
                    wakeLock.release();
                }
            } catch (Exception ignored) {
                // Ignore wake lock release error
            }
            wakeLock = null;
        }
    }

    private void requestTransientAudioFocus(AudioAttributes audioAttrs) {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (activeAudioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(activeAudioFocusRequest);
                }
                activeAudioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(audioAttrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setWillPauseWhenDucked(true)
                    .setOnAudioFocusChangeListener(focusChangeListener)
                    .build();
                int res = audioManager.requestAudioFocus(activeAudioFocusRequest);
                hasAudioFocus = (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            } else {
                @SuppressWarnings("deprecation")
                int res = audioManager.requestAudioFocus(
                    focusChangeListener,
                    AudioManager.STREAM_ALARM,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
                hasAudioFocus = (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            }
        } catch (Exception ignored) {
            hasAudioFocus = false;
        }
    }

    private void abandonTransientAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activeAudioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(activeAudioFocusRequest);
                activeAudioFocusRequest = null;
            } else if (hasAudioFocus) {
                @SuppressWarnings("deprecation")
                int ignored = audioManager.abandonAudioFocus(focusChangeListener);
            }
        } catch (Exception ignored) {
            // ignore focus cleanup error
        }
        hasAudioFocus = false;
    }

    private void releasePlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {
                // ignore
            }
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {
                // ignore
            }
            mediaPlayer = null;
        }
        abandonTransientAudioFocus();
    }

    private void startFlipMonitor() {
        if (sensorManager == null || accelerometer == null) return;
        startedAtMs = System.currentTimeMillis();
        sawNotFaceDown = false;
        faceDownSamples = 0;
        if (flipListenerRegistered) return;
        try {
            flipListenerRegistered = sensorManager.registerListener(
                this,
                accelerometer,
                SensorManager.SENSOR_DELAY_GAME
            );
        } catch (Exception ignored) {
            flipListenerRegistered = false;
        }
    }

    private void stopFlipMonitor() {
        if (sensorManager != null && flipListenerRegistered) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {
                // ignore
            }
        }
        flipListenerRegistered = false;
        sawNotFaceDown = false;
        faceDownSamples = 0;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!flipListenerRegistered || !flipEnabled || event == null || event.values == null || event.values.length < 3) {
            return;
        }
        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];

        if (z > -1.5f) {
            sawNotFaceDown = true;
            faceDownSamples = 0;
            return;
        }
        if (System.currentTimeMillis() - startedAtMs < 350L) {
            return;
        }
        if (sawNotFaceDown && z < -6.8f && Math.abs(x) < 6.0f && Math.abs(y) < 6.0f) {
            faceDownSamples++;
            if (faceDownSamples >= 2) {
                stopAllAndSelf("stop_flip");
            }
        } else {
            faceDownSamples = 0;
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // No action required
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        stopFlipMonitor();
        releaseWakeLock();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
