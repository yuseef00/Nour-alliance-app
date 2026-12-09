package com.yuseeftel.nourquran;

import android.animation.Animator;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

public class NourAdhanOverlayActivity extends AppCompatActivity {
    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_TIME = "extra_time";
    public static final String EXTRA_CITY = "extra_city";
    public static final String EXTRA_DUA = "extra_dua";
    public static final String EXTRA_FLIP_ENABLED = "extra_flip_enabled";

    private static volatile WeakReference<NourAdhanOverlayActivity> activeActivityRef = null;

    private TextView titleView;
    private TextView timeView;
    private TextView cityView;
    private TextView duaView;
    private TextView flipHintView;
    private TextView audioTitleView;
    private Button muteBtn;
    private View waveBar1;
    private View waveBar2;
    private View waveBar3;
    private View waveBar4;
    private AnimatorSet waveAnimatorSet;

    private String currentTitle = "حان الآن موعد أذان الفجر";
    private String currentTime = "";
    private String currentCity = "مكة المكرمة";
    private String currentDua = "";
    private String currentSoundKey = "athan_makkah";
    private boolean currentFlipEnabled = true;

    public static void finishIfActive() {
        WeakReference<NourAdhanOverlayActivity> ref = activeActivityRef;
        if (ref == null) return;
        NourAdhanOverlayActivity act = ref.get();
        if (act != null && !act.isFinishing() && !act.isDestroyed()) {
            act.runOnUiThread(() -> {
                if (!act.isFinishing() && !act.isDestroyed()) {
                    act.finish();
                }
            });
        }
    }

    public static void syncMuteStateIfActive(boolean muted) {
        WeakReference<NourAdhanOverlayActivity> ref = activeActivityRef;
        if (ref == null) return;
        NourAdhanOverlayActivity act = ref.get();
        if (act != null && !act.isFinishing() && !act.isDestroyed()) {
            act.runOnUiThread(() -> act.applyMuteVisualState(muted));
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        applyLockScreenWindowFlags();
        super.onCreate(savedInstanceState);
        activeActivityRef = new WeakReference<>(this);
        setContentView(R.layout.activity_adhan_overlay);

        titleView = findViewById(R.id.adhan_overlay_title);
        timeView = findViewById(R.id.adhan_overlay_time);
        cityView = findViewById(R.id.adhan_overlay_city);
        duaView = findViewById(R.id.adhan_overlay_dua);
        flipHintView = findViewById(R.id.adhan_overlay_flip_hint);
        audioTitleView = findViewById(R.id.adhan_overlay_audio_title);
        muteBtn = findViewById(R.id.btn_mute_adhan);
        waveBar1 = findViewById(R.id.wave_bar_1);
        waveBar2 = findViewById(R.id.wave_bar_2);
        waveBar3 = findViewById(R.id.wave_bar_3);
        waveBar4 = findViewById(R.id.wave_bar_4);

        Button closeBtn = findViewById(R.id.btn_close_overlay);
        Button stopBtn = findViewById(R.id.btn_stop_adhan);
        Button snoozeBtn = findViewById(R.id.btn_snooze_adhan);

        bindIntentData(getIntent());
        applyMuteVisualState(NourAdhanAudioService.isMuted());

        if (muteBtn != null) {
            muteBtn.setOnClickListener(v -> NourAdhanAudioService.toggleMute(this));
        }

        if (closeBtn != null) {
            closeBtn.setOnClickListener(v -> {
                NourAdhanAudioService.stopServiceAndSilence(this);
                finish();
            });
        }

        if (stopBtn != null) {
            stopBtn.setOnClickListener(v -> {
                NourAdhanAudioService.stopServiceAndSilence(this);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                    if (km != null && km.isKeyguardLocked()) {
                        km.requestDismissKeyguard(this, null);
                    }
                }
                Intent mainIntent = new Intent(this, MainActivity.class);
                mainIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(mainIntent);
                finish();
            });
        }

        if (snoozeBtn != null) {
            snoozeBtn.setOnClickListener(v -> {
                NourAdhanAudioService.stopServiceAndSilence(this);
                NourAdhanAlarmReceiver.scheduleSnoozeAlarm(
                    getApplicationContext(),
                    currentTitle,
                    currentTime,
                    currentCity,
                    currentDua,
                    currentSoundKey,
                    currentFlipEnabled,
                    5L * 60L * 1000L
                );
                Toast.makeText(this, "سيتم تذكيرك بالأذان بعد ٥ دقائق", Toast.LENGTH_SHORT).show();
                finish();
            });
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        bindIntentData(intent);
        applyMuteVisualState(NourAdhanAudioService.isMuted());
    }

    @Override
    protected void onDestroy() {
        stopWaveAnimation();
        WeakReference<NourAdhanOverlayActivity> ref = activeActivityRef;
        if (ref != null && ref.get() == this) {
            activeActivityRef = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void applyLockScreenWindowFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        );
    }

    private void bindIntentData(Intent intent) {
        if (intent == null) return;
        String title = intent.getStringExtra(EXTRA_TITLE);
        String timeStr = intent.getStringExtra(EXTRA_TIME);
        String city = intent.getStringExtra(EXTRA_CITY);
        String dua = intent.getStringExtra(EXTRA_DUA);
        String soundKey = intent.getStringExtra(NourAdhanAudioService.EXTRA_SOUND_KEY);
        currentFlipEnabled = intent.getBooleanExtra(EXTRA_FLIP_ENABLED, true);

        if (title != null && !title.isEmpty()) currentTitle = title;
        if (timeStr != null) currentTime = timeStr;
        if (city != null && !city.isEmpty()) currentCity = city;
        if (dua != null) currentDua = dua;
        if (soundKey != null && !soundKey.isEmpty()) currentSoundKey = soundKey;

        if (titleView != null) {
            titleView.setText(currentTitle);
        }
        if (timeView != null) {
            if (!currentTime.isEmpty()) {
                timeView.setVisibility(View.VISIBLE);
                timeView.setText(currentTime);
            } else {
                timeView.setVisibility(View.GONE);
            }
        }
        if (cityView != null) {
            cityView.setText(
                currentCity.contains("حيّ على الصلاة")
                    ? currentCity
                    : "حيّ على الصلاة • " + currentCity
            );
        }
        if (duaView != null && !currentDua.isEmpty()) {
            duaView.setText(currentDua);
        }
        if (flipHintView != null) {
            flipHintView.setVisibility(currentFlipEnabled ? View.VISIBLE : View.GONE);
        }
    }

    private void applyMuteVisualState(boolean muted) {
        if (muteBtn != null) {
            muteBtn.setText(muted ? "إلغاء الكتم" : "كتم الصوت");
            muteBtn.setTextColor(muted ? 0xFF6C1530 : 0xFF554245);
        }
        if (audioTitleView != null) {
            audioTitleView.setText(muted ? "الصوت مكتوم مؤقتاً" : "أذان مباشر • صوت واضح");
            audioTitleView.setTextColor(muted ? 0xFF887275 : 0xFF276866);
        }
        if (muted) {
            stopWaveAnimation();
        } else {
            startWaveAnimation();
        }
    }

    private void startWaveAnimation() {
        stopWaveAnimation();
        View[] bars = new View[] { waveBar1, waveBar2, waveBar3, waveBar4 };
        long[] durations = new long[] { 520L, 420L, 600L, 470L };
        List<Animator> animators = new ArrayList<>();
        for (int i = 0; i < bars.length; i++) {
            View bar = bars[i];
            if (bar == null) continue;
            bar.setAlpha(1f);
            ObjectAnimator anim = ObjectAnimator.ofFloat(bar, View.SCALE_Y, 0.45f, 1.35f);
            anim.setDuration(durations[i]);
            anim.setStartDelay(i * 90L);
            anim.setRepeatMode(ValueAnimator.REVERSE);
            anim.setRepeatCount(ValueAnimator.INFINITE);
            anim.setInterpolator(new AccelerateDecelerateInterpolator());
            animators.add(anim);
        }
        if (!animators.isEmpty()) {
            waveAnimatorSet = new AnimatorSet();
            waveAnimatorSet.playTogether(animators);
            waveAnimatorSet.start();
        }
    }

    private void stopWaveAnimation() {
        if (waveAnimatorSet != null) {
            waveAnimatorSet.cancel();
            waveAnimatorSet = null;
        }
        View[] bars = new View[] { waveBar1, waveBar2, waveBar3, waveBar4 };
        for (View bar : bars) {
            if (bar != null) {
                bar.setScaleY(0.6f);
                bar.setAlpha(0.45f);
            }
        }
    }
}
