package com.soundlex.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "soundlex_playback";
    public static final int NOTIF_ID = 4107;

    public static final String ACTION_UPDATE = "com.soundlex.app.action.UPDATE";
    public static final String ACTION_STOP = "com.soundlex.app.action.STOP";
    public static final String ACTION_PREV = "com.soundlex.app.action.PREV";
    public static final String ACTION_TOGGLE = "com.soundlex.app.action.TOGGLE";
    public static final String ACTION_NEXT = "com.soundlex.app.action.NEXT";

    private MediaSessionCompat mediaSession;
    private PowerManager.WakeLock wakeLock;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String currentTitle = "Soundlex";
    private String currentArtist = "";
    private String currentCoverUrl = "";
    private Bitmap currentArtwork = null;
    private boolean isPlaying = false;
    private long currentDurationMs = 0L;
    private long currentPositionMs = 0L;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();

        mediaSession = new MediaSessionCompat(this, "SoundlexMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                MediaNotificationPlugin.emitMediaAction("play");
            }

            @Override
            public void onPause() {
                MediaNotificationPlugin.emitMediaAction("pause");
            }

            @Override
            public void onSkipToNext() {
                MediaNotificationPlugin.emitMediaAction("next");
            }

            @Override
            public void onSkipToPrevious() {
                MediaNotificationPlugin.emitMediaAction("prev");
            }
        });
        mediaSession.setActive(true);

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Soundlex::MediaPlayback");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_STICKY;
        }
        String action = intent.getAction();
        switch (action) {
            case ACTION_STOP:
                releaseWakeLock();
                stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            case ACTION_PREV:
                MediaNotificationPlugin.emitMediaAction("prev");
                return START_STICKY;
            case ACTION_TOGGLE:
                MediaNotificationPlugin.emitMediaAction("toggle");
                return START_STICKY;
            case ACTION_NEXT:
                MediaNotificationPlugin.emitMediaAction("next");
                return START_STICKY;
            case ACTION_UPDATE:
            default:
                String t = intent.getStringExtra("title");
                String a = intent.getStringExtra("artist");
                String c = intent.getStringExtra("coverUrl");
                currentTitle = (t != null && !t.isEmpty()) ? t : "Soundlex";
                currentArtist = a != null ? a : "";
                isPlaying = intent.getBooleanExtra("isPlaying", false);
                currentDurationMs = intent.getLongExtra("durationMs", 0L);
                currentPositionMs = intent.getLongExtra("positionMs", 0L);

                if (isPlaying) {
                    acquireWakeLock();
                } else {
                    releaseWakeLock();
                }

                String safeCover = c != null ? c : "";
                if (!safeCover.equals(currentCoverUrl)) {
                    currentCoverUrl = safeCover;
                    currentArtwork = null;
                    if (!safeCover.isEmpty() && safeCover.startsWith("http")) {
                        fetchArtworkAsync(safeCover);
                    }
                }

                pushNotification();
                return START_STICKY;
        }
    }

    private void fetchArtworkAsync(final String urlStr) {
        executor.execute(() -> {
            Bitmap bmp = null;
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setDoInput(true);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    bmp = BitmapFactory.decodeStream(is);
                }
            } catch (Exception ignored) {
                bmp = null;
            } finally {
                if (conn != null) conn.disconnect();
            }
            if (bmp != null && urlStr.equals(currentCoverUrl)) {
                final Bitmap finalBmp = bmp;
                mainHandler.post(() -> {
                    if (urlStr.equals(currentCoverUrl)) {
                        currentArtwork = finalBmp;
                        pushNotification();
                    }
                });
            }
        });
    }

    private void pushNotification() {
        long actions = PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS;
        int state = isPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;

        mediaSession.setPlaybackState(new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(state, currentPositionMs, isPlaying ? 1.0f : 0.0f)
                .build());

        MediaMetadataCompat.Builder metaBuilder = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, currentDurationMs);
        if (currentArtwork != null) {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, currentArtwork);
        }
        mediaSession.setMetadata(metaBuilder.build());

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentPi = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        PendingIntent prevPi = PendingIntent.getService(
                this, 1, new Intent(this, MediaPlaybackService.class).setAction(ACTION_PREV), piFlags);
        PendingIntent togglePi = PendingIntent.getService(
                this, 2, new Intent(this, MediaPlaybackService.class).setAction(ACTION_TOGGLE), piFlags);
        PendingIntent nextPi = PendingIntent.getService(
                this, 3, new Intent(this, MediaPlaybackService.class).setAction(ACTION_NEXT), piFlags);

        int toggleIcon = isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String toggleLabel = isPlaying ? "Pause" : "Play";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setContentIntent(contentPi)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setOngoing(isPlaying)
                .addAction(android.R.drawable.ic_media_previous, "Previous", prevPi)
                .addAction(toggleIcon, toggleLabel, togglePi)
                .addAction(android.R.drawable.ic_media_next, "Next", nextPi)
                .setStyle(new MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        if (currentArtwork != null) {
            builder.setLargeIcon(currentArtwork);
        }

        Notification notification = builder.build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, notification);
        }
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "Soundlex Playback",
                    NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Audio playback controls");
            ch.setShowBadge(false);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        executor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
