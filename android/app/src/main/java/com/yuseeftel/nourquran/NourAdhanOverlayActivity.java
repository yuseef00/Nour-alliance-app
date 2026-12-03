package com.yuseeftel.nourquran;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import java.lang.ref.WeakReference;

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

        Button stopBtn = findViewById(R.id.btn_stop_adhan);
        Button openAppBtn = findViewById(R.id.btn_open_app);

        bindIntentData(getIntent());

        if (stopBtn != null) {
            stopBtn.setOnClickListener(v -> {
                NourAdhanAudioService.stopServiceAndSilence(this);
                finish();
            });
        }

        if (openAppBtn != null) {
            openAppBtn.setOnClickListener(v -> {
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
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        bindIntentData(intent);
    }

    @Override
    protected void onDestroy() {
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
        boolean flipEnabled = intent.getBooleanExtra(EXTRA_FLIP_ENABLED, true);

        if (titleView != null && title != null && !title.isEmpty()) {
            titleView.setText(title);
        }
        if (timeView != null) {
            if (timeStr != null && !timeStr.isEmpty()) {
                timeView.setVisibility(View.VISIBLE);
                timeView.setText(timeStr);
            } else {
                timeView.setVisibility(View.GONE);
            }
        }
        if (cityView != null && city != null && !city.isEmpty()) {
            cityView.setText(city);
        }
        if (duaView != null && dua != null && !dua.isEmpty()) {
            duaView.setText(dua);
        }
        if (flipHintView != null) {
            flipHintView.setVisibility(flipEnabled ? View.VISIBLE : View.GONE);
        }
    }
}
