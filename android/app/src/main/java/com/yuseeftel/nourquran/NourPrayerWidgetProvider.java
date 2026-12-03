package com.yuseeftel.nourquran;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class NourPrayerWidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "nour_prayer_widget_prefs";

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        ComponentName provider = new ComponentName(context, NourPrayerWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(provider);
        if (widgetIds == null || widgetIds.length == 0) return;
        for (int widgetId : widgetIds) {
            updateSingleWidget(context, manager, widgetId);
        }
    }

    public static void updateSingleWidget(Context context, AppWidgetManager manager, int widgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        String title = prefs.getString("title", "نور · مواقيت الصلاة");
        String city = prefs.getString("city", "مكة المكرمة");
        String nextPill = prefs.getString("nextPill", "افتح نور للمواقيت");
        String nextKey = prefs.getString("nextKey", "");

        String fajrLabel = prefs.getString("fajrLabel", "الفجر");
        String fajrTime = prefs.getString("fajrTime", "--:--");
        String dhuhrLabel = prefs.getString("dhuhrLabel", "الظهر");
        String dhuhrTime = prefs.getString("dhuhrTime", "--:--");
        String asrLabel = prefs.getString("asrLabel", "العصر");
        String asrTime = prefs.getString("asrTime", "--:--");
        String maghribLabel = prefs.getString("maghribLabel", "المغرب");
        String maghribTime = prefs.getString("maghribTime", "--:--");
        String ishaLabel = prefs.getString("ishaLabel", "العشاء");
        String ishaTime = prefs.getString("ishaTime", "--:--");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_prayer_times);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_city, city);
        views.setTextViewText(R.id.widget_next_pill, nextPill);

        views.setTextViewText(R.id.label_fajr, fajrLabel);
        views.setTextViewText(R.id.time_fajr, fajrTime);
        views.setTextViewText(R.id.label_dhuhr, dhuhrLabel);
        views.setTextViewText(R.id.time_dhuhr, dhuhrTime);
        views.setTextViewText(R.id.label_asr, asrLabel);
        views.setTextViewText(R.id.time_asr, asrTime);
        views.setTextViewText(R.id.label_maghrib, maghribLabel);
        views.setTextViewText(R.id.time_maghrib, maghribTime);
        views.setTextViewText(R.id.label_isha, ishaLabel);
        views.setTextViewText(R.id.time_isha, ishaTime);

        applyHighlight(views, R.id.cell_fajr, R.id.label_fajr, R.id.time_fajr, "fajr".equals(nextKey));
        applyHighlight(views, R.id.cell_dhuhr, R.id.label_dhuhr, R.id.time_dhuhr, "dhuhr".equals(nextKey));
        applyHighlight(views, R.id.cell_asr, R.id.label_asr, R.id.time_asr, "asr".equals(nextKey));
        applyHighlight(views, R.id.cell_maghrib, R.id.label_maghrib, R.id.time_maghrib, "maghrib".equals(nextKey));
        applyHighlight(views, R.id.cell_isha, R.id.label_isha, R.id.time_isha, "isha".equals(nextKey));

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            995,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        manager.updateAppWidget(widgetId, views);
    }

    private static void applyHighlight(
        RemoteViews views,
        int cellId,
        int labelId,
        int timeId,
        boolean active
    ) {
        views.setInt(
            cellId,
            "setBackgroundResource",
            active ? R.drawable.widget_prayer_active_bg : R.drawable.widget_prayer_cell_bg
        );
        views.setTextColor(labelId, active ? 0xFFF9E29C : 0xFFD5E3DC);
        views.setTextColor(timeId, active ? 0xFFFFFFFF : 0xFFF7F3EA);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, widgetId);
        }
    }
}
