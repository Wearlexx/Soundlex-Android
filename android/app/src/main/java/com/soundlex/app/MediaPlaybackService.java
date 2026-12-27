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
import android.media.audiofx.EnvironmentalReverb;
import android.media.audiofx.Equalizer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;

import com.getcapacitor.JSObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "soundlex_playback";
    public static final int NOTIF_ID = 4107;

    public static final String ACTION_UPDATE = "com.soundlex.app.action.UPDATE";
    public static final String ACTION_LOAD_PLAY = "com.soundlex.app.action.LOAD_PLAY";
    public static final String ACTION_PLAY = "com.soundlex.app.action.PLAY";
    public static final String ACTION_PAUSE = "com.soundlex.app.action.PAUSE";
    public static final String ACTION_SEEK = "com.soundlex.app.action.SEEK";
    public static final String ACTION_SET_EFFECT = "com.soundlex.app.action.SET_EFFECT";
    public static final String ACTION_SET_EQ = "com.soundlex.app.action.SET_EQ";
    public static final String ACTION_STOP = "com.soundlex.app.action.STOP";
    public static final String ACTION_PREV = "com.soundlex.app.action.PREV";
    public static final String ACTION_TOGGLE = "com.soundlex.app.action.TOGGLE";
    public static final String ACTION_NEXT = "com.soundlex.app.action.NEXT";

    private MediaSessionCompat mediaSession;
    private ExoPlayer exoPlayer;
    private Equalizer nativeEq;
    private EnvironmentalReverb nativeReverb;
    private int attachedAudioSessionId = C.AUDIO_SESSION_ID_UNSET;
    private boolean nativeMode = false;
    private float effectSpeed = 1.0f;
    private int effectReverb = 0;
    private final float[] eqBandsDb = new float[]{0f, 0f, 0f, 0f, 0f};

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String currentTitle = "Soundlex";
    private String currentArtist = "";
    private String currentCoverUrl = "";
    private Bitmap currentArtwork = null;
    private boolean isPlaying = false;
    private long currentDurationMs = 0L;
    private long currentPositionMs = 0L;

    private final Runnable progressTicker = new Runnable() {
        @Override
        public void run() {
            if (nativeMode && exoPlayer != null && exoPlayer.isPlaying()) {
                currentPositionMs = Math.max(0L, exoPlayer.getCurrentPosition());
                long dur = exoPlayer.getDuration();
                if (dur > 0 && dur != C.TIME_UNSET) {
                    currentDurationMs = dur;
                }
                JSObject payload = new JSObject();
                payload.put("currentTime", currentPositionMs / 1000.0);
                payload.put("duration", currentDurationMs / 1000.0);
                MediaNotificationPlugin.emitPlaybackEvent("timeUpdate", payload);
                mainHandler.postDelayed(this, 500);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();

        mediaSession = new MediaSessionCompat(this, "SoundlexMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                if (nativeMode && exoPlayer != null) exoPlayer.play();
                else MediaNotificationPlugin.emitMediaAction("play");
            }

            @Override
            public void onPause() {
                if (nativeMode && exoPlayer != null) exoPlayer.pause();
                else MediaNotificationPlugin.emitMediaAction("pause");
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
    }

    private void ensureExoPlayer() {
        if (exoPlayer != null) return;
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                .build();

        exoPlayer = new ExoPlayer.Builder(this)
                .setAudioAttributes(attrs, /* handleAudioFocus= */ true)
                .setHandleAudioBecomingNoisy(true)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();

        exoPlayer.addListener(new Player.Listener() {
            @Override
            public void onIsPlayingChanged(boolean playing) {
                isPlaying = playing;
                if (playing) {
                    currentPositionMs = Math.max(0L, exoPlayer.getCurrentPosition());
                    startTicker();
                } else {
                    mainHandler.removeCallbacks(progressTicker);
                }
                emitPlayState(playing);
                pushNotification();
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_BUFFERING) {
                    JSObject buf = new JSObject();
                    buf.put("buffering", true);
                    MediaNotificationPlugin.emitPlaybackEvent("buffering", buf);
                } else if (playbackState == Player.STATE_READY) {
                    JSObject buf = new JSObject();
                    buf.put("buffering", false);
                    MediaNotificationPlugin.emitPlaybackEvent("buffering", buf);
                    long dur = exoPlayer.getDuration();
                    if (dur > 0 && dur != C.TIME_UNSET) {
                        currentDurationMs = dur;
                        JSObject durPayload = new JSObject();
                        durPayload.put("duration", currentDurationMs / 1000.0);
                        MediaNotificationPlugin.emitPlaybackEvent("durationChange", durPayload);
                    }
                    attachAudioEffectsIfNeeded(exoPlayer.getAudioSessionId());
                    applyNativeEffect();
                    applyNativeEq();
                    pushNotification();
                } else if (playbackState == Player.STATE_ENDED) {
                    JSObject buf = new JSObject();
                    buf.put("buffering", false);
                    MediaNotificationPlugin.emitPlaybackEvent("buffering", buf);
                    isPlaying = false;
                    mainHandler.removeCallbacks(progressTicker);
                    emitPlayState(false);
                    pushNotification();
                    MediaNotificationPlugin.emitPlaybackEvent("ended", new JSObject());
                } else if (playbackState == Player.STATE_IDLE) {
                    JSObject buf = new JSObject();
                    buf.put("buffering", false);
                    MediaNotificationPlugin.emitPlaybackEvent("buffering", buf);
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                isPlaying = false;
                mainHandler.removeCallbacks(progressTicker);
                emitPlayState(false);
                JSObject err = new JSObject();
                err.put("message", "Ошибка потока: " + error.getErrorCodeName());
                MediaNotificationPlugin.emitPlaybackEvent("error", err);
                pushNotification();
            }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_STICKY;
        }
        String action = intent.getAction();
        switch (action) {
            case ACTION_STOP:
                releaseNativePlayer();
                stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            case ACTION_LOAD_PLAY: {
                String url = intent.getStringExtra("url");
                String t = intent.getStringExtra("title");
                String a = intent.getStringExtra("artist");
                String c = intent.getStringExtra("coverUrl");
                effectSpeed = clamp(intent.getFloatExtra("speed", 1.0f), 0.7f, 1.4f);
                effectReverb = Math.max(0, Math.min(80, intent.getIntExtra("reverb", 0)));
                currentTitle = (t != null && !t.isEmpty()) ? t : "Soundlex";
                currentArtist = a != null ? a : "";
                updateArtworkIfChanged(c);
                loadAndPlayNative(url);
                return START_STICKY;
            }
            case ACTION_PLAY:
                if (nativeMode && exoPlayer != null) exoPlayer.play();
                return START_STICKY;
            case ACTION_PAUSE:
                if (nativeMode && exoPlayer != null) exoPlayer.pause();
                return START_STICKY;
            case ACTION_SEEK:
                if (nativeMode && exoPlayer != null) {
                    long posMs = Math.max(0L, intent.getLongExtra("positionMs", 0L));
                    exoPlayer.seekTo(posMs);
                    currentPositionMs = posMs;
                    pushNotification();
                }
                return START_STICKY;
            case ACTION_SET_EFFECT:
                effectSpeed = clamp(intent.getFloatExtra("speed", effectSpeed), 0.7f, 1.4f);
                effectReverb = Math.max(0, Math.min(80, intent.getIntExtra("reverb", effectReverb)));
                applyNativeEffect();
                return START_STICKY;
            case ACTION_SET_EQ: {
                int idx = intent.getIntExtra("index", -1);
                float db = intent.getFloatExtra("db", 0f);
                if (idx >= 0 && idx < eqBandsDb.length) {
                    eqBandsDb[idx] = clamp(db, -10f, 10f);
                    applyNativeEq();
                }
                return START_STICKY;
            }
            case ACTION_PREV:
                MediaNotificationPlugin.emitMediaAction("prev");
                return START_STICKY;
            case ACTION_TOGGLE:
                if (nativeMode && exoPlayer != null) {
                    if (exoPlayer.isPlaying()) exoPlayer.pause();
                    else exoPlayer.play();
                } else {
                    MediaNotificationPlugin.emitMediaAction("toggle");
                }
                return START_STICKY;
            case ACTION_NEXT:
                MediaNotificationPlugin.emitMediaAction("next");
                return START_STICKY;
            case ACTION_UPDATE:
            default: {
                String t = intent.getStringExtra("title");
                String a = intent.getStringExtra("artist");
                String c = intent.getStringExtra("coverUrl");
                currentTitle = (t != null && !t.isEmpty()) ? t : "Soundlex";
                currentArtist = a != null ? a : "";
                if (!nativeMode) {
                    isPlaying = intent.getBooleanExtra("isPlaying", false);
                    currentDurationMs = intent.getLongExtra("durationMs", 0L);
                    currentPositionMs = intent.getLongExtra("positionMs", 0L);
                }
                updateArtworkIfChanged(c);
                pushNotification();
                return START_STICKY;
            }
        }
    }

    private void loadAndPlayNative(String url) {
        if (url == null || url.isEmpty()) return;
        nativeMode = true;
        currentPositionMs = 0L;
        currentDurationMs = 0L;
        ensureExoPlayer();
        pushNotification();

        try {
            exoPlayer.stop();
            exoPlayer.setMediaItem(MediaItem.fromUri(url));
            exoPlayer.setPlaybackParameters(new PlaybackParameters(effectSpeed, effectSpeed));
            exoPlayer.prepare();
            exoPlayer.play();
        } catch (Exception e) {
            isPlaying = false;
            JSObject err = new JSObject();
            err.put("message", "Не удалось запустить аудиопоток");
            MediaNotificationPlugin.emitPlaybackEvent("error", err);
            pushNotification();
        }
    }

    private void attachAudioEffectsIfNeeded(int sessionId) {
        if (sessionId == C.AUDIO_SESSION_ID_UNSET || sessionId == 0) return;
        if (sessionId == attachedAudioSessionId) return;
        releaseEffects();
        attachedAudioSessionId = sessionId;
        try {
            nativeEq = new Equalizer(0, sessionId);
            nativeEq.setEnabled(true);
        } catch (Exception ignored) {
            nativeEq = null;
        }
        try {
            nativeReverb = new EnvironmentalReverb(0, sessionId);
            nativeReverb.setDecayTime(1800);
            nativeReverb.setReverbLevel((short) -1000);
            nativeReverb.setDensity((short) 800);
            nativeReverb.setDiffusion((short) 900);
            nativeReverb.setEnabled(false);
        } catch (Exception ignored) {
            nativeReverb = null;
        }
    }

    private void applyNativeEffect() {
        if (exoPlayer != null) {
            try {
                exoPlayer.setPlaybackParameters(new PlaybackParameters(effectSpeed, effectSpeed));
            } catch (Exception ignored) {
            }
        }
        if (nativeReverb != null) {
            try {
                boolean enabled = effectReverb > 0;
                nativeReverb.setEnabled(enabled);
                if (enabled) {
                    nativeReverb.setDecayTime(Math.min(4000, 1000 + (effectReverb * 28)));
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void applyNativeEq() {
        if (nativeEq == null) return;
        try {
            short numBands = nativeEq.getNumberOfBands();
            short[] range = nativeEq.getBandLevelRange();
            short minMb = range[0];
            short maxMb = range[1];
            for (short b = 0; b < numBands; b++) {
                int srcIdx = Math.min(eqBandsDb.length - 1,
                        Math.round((b / (float) Math.max(1, numBands - 1)) * (eqBandsDb.length - 1)));
                short levelMb = (short) Math.max(minMb, Math.min(maxMb, Math.round(eqBandsDb[srcIdx] * 100f)));
                nativeEq.setBandLevel(b, levelMb);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseEffects() {
        if (nativeEq != null) {
            try { nativeEq.release(); } catch (Exception ignored) {}
            nativeEq = null;
        }
        if (nativeReverb != null) {
            try { nativeReverb.release(); } catch (Exception ignored) {}
            nativeReverb = null;
        }
        attachedAudioSessionId = C.AUDIO_SESSION_ID_UNSET;
    }

    private void releaseNativePlayer() {
        mainHandler.removeCallbacks(progressTicker);
        releaseEffects();
        if (exoPlayer != null) {
            try { exoPlayer.release(); } catch (Exception ignored) {}
            exoPlayer = null;
        }
    }

    private void startTicker() {
        mainHandler.removeCallbacks(progressTicker);
        mainHandler.postDelayed(progressTicker, 400);
    }

    private void emitPlayState(boolean playing) {
        JSObject payload = new JSObject();
        payload.put("playing", playing);
        MediaNotificationPlugin.emitPlaybackEvent("playStateChange", payload);
    }

    private void updateArtworkIfChanged(String coverUrl) {
        String safeCover = coverUrl != null ? coverUrl : "";
        if (!safeCover.equals(currentCoverUrl)) {
            currentCoverUrl = safeCover;
            currentArtwork = null;
            if (!safeCover.isEmpty() && safeCover.startsWith("http")) {
                fetchArtworkAsync(safeCover);
            }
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
                .setState(state, currentPositionMs, isPlaying ? effectSpeed : 0.0f)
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

    private static float clamp(float val, float min, float max) {
        return Math.max(min, Math.min(max, val));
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
        releaseNativePlayer();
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
