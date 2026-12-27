package com.soundlex.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.audiofx.EnvironmentalReverb;
import android.media.audiofx.Equalizer;
import android.net.wifi.WifiManager;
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

import com.getcapacitor.JSObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaPlaybackService extends Service implements AudioManager.OnAudioFocusChangeListener {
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
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;

    private MediaPlayer mediaPlayer;
    private Equalizer nativeEq;
    private EnvironmentalReverb nativeReverb;
    private boolean nativeMode = false;
    private boolean isPrepared = false;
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
            if (nativeMode && mediaPlayer != null && isPrepared) {
                try {
                    if (mediaPlayer.isPlaying()) {
                        currentPositionMs = Math.max(0L, mediaPlayer.getCurrentPosition());
                        long dur = Math.max(0L, mediaPlayer.getDuration());
                        if (dur > 0) currentDurationMs = dur;
                        JSObject payload = new JSObject();
                        payload.put("currentTime", currentPositionMs / 1000.0);
                        payload.put("duration", currentDurationMs / 1000.0);
                        MediaNotificationPlugin.emitPlaybackEvent("timeUpdate", payload);
                        mainHandler.postDelayed(this, 500);
                        return;
                    }
                } catch (Exception ignored) {
                }
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();

        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        mediaSession = new MediaSessionCompat(this, "SoundlexMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                if (nativeMode) playNative();
                else MediaNotificationPlugin.emitMediaAction("play");
            }

            @Override
            public void onPause() {
                if (nativeMode) pauseNative();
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

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Soundlex::MediaPlayback");
            wakeLock.setReferenceCounted(false);
        }

        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wm != null) {
            int wifiMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
            wifiLock = wm.createWifiLock(wifiMode, "Soundlex::WifiLock");
            wifiLock.setReferenceCounted(false);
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
                releaseNativePlayer();
                abandonFocus();
                releaseLocks();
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
                if (nativeMode) playNative();
                return START_STICKY;
            case ACTION_PAUSE:
                if (nativeMode) pauseNative();
                return START_STICKY;
            case ACTION_SEEK:
                if (nativeMode) seekNative(intent.getLongExtra("positionMs", 0L));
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
                if (nativeMode) {
                    if (isPlaying) pauseNative();
                    else playNative();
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
                    if (isPlaying) acquireLocks();
                    else releaseLocks();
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
        isPrepared = false;
        isPlaying = false;
        currentPositionMs = 0L;
        mainHandler.removeCallbacks(progressTicker);
        releaseNativePlayer();

        requestFocus();
        acquireLocks();
        pushNotification();

        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mp.setDataSource(url);

            mp.setOnPreparedListener(player -> {
                if (player != mediaPlayer) return;
                isPrepared = true;
                currentDurationMs = Math.max(0L, player.getDuration());
                attachAudioEffects(player);
                applyNativeEffect();
                applyNativeEq();
                player.start();
                isPlaying = true;

                JSObject durPayload = new JSObject();
                durPayload.put("duration", currentDurationMs / 1000.0);
                MediaNotificationPlugin.emitPlaybackEvent("durationChange", durPayload);
                emitPlayState(true);
                pushNotification();
                startTicker();
            });

            mp.setOnCompletionListener(player -> {
                if (player != mediaPlayer) return;
                isPlaying = false;
                mainHandler.removeCallbacks(progressTicker);
                emitPlayState(false);
                pushNotification();
                MediaNotificationPlugin.emitPlaybackEvent("ended", new JSObject());
            });

            mp.setOnErrorListener((player, what, extra) -> {
                if (player != mediaPlayer) return true;
                isPlaying = false;
                isPrepared = false;
                mainHandler.removeCallbacks(progressTicker);
                releaseLocks();
                emitPlayState(false);
                JSObject err = new JSObject();
                err.put("message", "Ошибка аудиопотока (" + what + ")");
                MediaNotificationPlugin.emitPlaybackEvent("error", err);
                pushNotification();
                return true;
            });

            mediaPlayer = mp;
            mp.prepareAsync();
        } catch (Exception e) {
            isPlaying = false;
            isPrepared = false;
            releaseLocks();
            JSObject err = new JSObject();
            err.put("message", "Не удалось запустить поток");
            MediaNotificationPlugin.emitPlaybackEvent("error", err);
            pushNotification();
        }
    }

    private void playNative() {
        if (mediaPlayer == null || !isPrepared) return;
        try {
            requestFocus();
            acquireLocks();
            mediaPlayer.start();
            applyNativeEffect();
            isPlaying = true;
            emitPlayState(true);
            pushNotification();
            startTicker();
        } catch (Exception ignored) {
        }
    }

    private void pauseNative() {
        if (mediaPlayer == null || !isPrepared) return;
        try {
            if (mediaPlayer.isPlaying()) {
                mediaPlayer.pause();
            }
            currentPositionMs = Math.max(0L, mediaPlayer.getCurrentPosition());
            isPlaying = false;
            mainHandler.removeCallbacks(progressTicker);
            releaseLocks();
            emitPlayState(false);
            pushNotification();
        } catch (Exception ignored) {
        }
    }

    private void seekNative(long posMs) {
        if (mediaPlayer == null || !isPrepared) return;
        try {
            long clamped = Math.max(0L, currentDurationMs > 0 ? Math.min(currentDurationMs, posMs) : posMs);
            mediaPlayer.seekTo((int) clamped);
            currentPositionMs = clamped;
            pushNotification();
        } catch (Exception ignored) {
        }
    }

    private void attachAudioEffects(MediaPlayer mp) {
        try {
            int sid = mp.getAudioSessionId();
            if (sid != 0) {
                try {
                    nativeEq = new Equalizer(0, sid);
                    nativeEq.setEnabled(true);
                } catch (Exception ignored) {
                    nativeEq = null;
                }
                try {
                    nativeReverb = new EnvironmentalReverb(0, sid);
                    nativeReverb.setDecayTime(1800);
                    nativeReverb.setReverbLevel((short) -1000);
                    nativeReverb.setDensity((short) 800);
                    nativeReverb.setDiffusion((short) 900);
                    nativeReverb.setEnabled(false);
                    mp.attachAuxEffect(nativeReverb.getId());
                    mp.setAuxEffectSendLevel(0f);
                } catch (Exception ignored) {
                    nativeReverb = null;
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void applyNativeEffect() {
        if (mediaPlayer == null || !isPrepared) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                boolean wasPlaying = mediaPlayer.isPlaying();
                PlaybackParams params = mediaPlayer.getPlaybackParams();
                params.setSpeed(effectSpeed);
                params.setPitch(effectSpeed);
                mediaPlayer.setPlaybackParams(params);
                if (!wasPlaying && mediaPlayer.isPlaying()) {
                    mediaPlayer.pause();
                }
            } catch (Exception ignored) {
            }
        }
        if (nativeReverb != null) {
            try {
                boolean enabled = effectReverb > 0;
                nativeReverb.setEnabled(enabled);
                if (enabled) {
                    int decay = 1000 + (effectReverb * 28);
                    nativeReverb.setDecayTime(Math.min(4000, decay));
                    mediaPlayer.setAuxEffectSendLevel(Math.min(1.0f, effectReverb / 80.0f));
                } else {
                    mediaPlayer.setAuxEffectSendLevel(0f);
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
                int srcIdx = Math.min(eqBandsDb.length - 1, Math.round((b / (float) Math.max(1, numBands - 1)) * (eqBandsDb.length - 1)));
                short levelMb = (short) Math.max(minMb, Math.min(maxMb, Math.round(eqBandsDb[srcIdx] * 100f)));
                nativeEq.setBandLevel(b, levelMb);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseNativePlayer() {
        mainHandler.removeCallbacks(progressTicker);
        if (nativeEq != null) {
            try { nativeEq.release(); } catch (Exception ignored) {}
            nativeEq = null;
        }
        if (nativeReverb != null) {
            try { nativeReverb.release(); } catch (Exception ignored) {}
            nativeReverb = null;
        }
        if (mediaPlayer != null) {
            try { mediaPlayer.reset(); } catch (Exception ignored) {}
            try { mediaPlayer.release(); } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        isPrepared = false;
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

    private void requestFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focusRequest == null) {
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                            .setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                    .build())
                            .setOnAudioFocusChangeListener(this)
                            .build();
                }
                audioManager.requestAudioFocus(focusRequest);
            } else {
                audioManager.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
        } catch (Exception ignored) {
        }
    }

    private void abandonFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(this);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onAudioFocusChange(int focusChange) {
        if (!nativeMode || mediaPlayer == null || !isPrepared) return;
        switch (focusChange) {
            case AudioManager.AUDIOFOCUS_GAIN:
                try { mediaPlayer.setVolume(1.0f, 1.0f); } catch (Exception ignored) {}
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                try { mediaPlayer.setVolume(0.25f, 0.25f); } catch (Exception ignored) {}
                break;
            case AudioManager.AUDIOFOCUS_LOSS:
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                pauseNative();
                break;
        }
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

    private void acquireLocks() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            }
        } catch (Exception ignored) {
        }
        try {
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {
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
        abandonFocus();
        releaseLocks();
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
