package com.soundlex.app;

import android.content.Intent;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MediaNotification")
public class MediaNotificationPlugin extends Plugin {
    private static MediaNotificationPlugin instance;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.handleOnDestroy();
    }

    public static void emitMediaAction(String action) {
        MediaNotificationPlugin plugin = instance;
        if (plugin != null) {
            JSObject data = new JSObject();
            data.put("action", action);
            plugin.notifyListeners("mediaAction", data);
        }
    }

    public static void emitPlaybackEvent(String type, JSObject payload) {
        MediaNotificationPlugin plugin = instance;
        if (plugin != null) {
            JSObject data = payload != null ? payload : new JSObject();
            data.put("type", type);
            plugin.notifyListeners("playbackEvent", data);
        }
    }

    private void sendAction(Intent intent, boolean foreground) {
        try {
            if (foreground) {
                ContextCompat.startForegroundService(getContext(), intent);
            } else {
                getContext().startService(intent);
            }
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_UPDATE);
        intent.putExtra("title", call.getString("title", "Soundlex"));
        intent.putExtra("artist", call.getString("artist", ""));
        intent.putExtra("coverUrl", call.getString("coverUrl", ""));
        intent.putExtra("isPlaying", Boolean.TRUE.equals(call.getBoolean("isPlaying", false)));
        Double dur = call.getDouble("durationSec", 0.0);
        Double pos = call.getDouble("positionSec", 0.0);
        intent.putExtra("durationMs", dur != null ? Math.round(dur * 1000.0) : 0L);
        intent.putExtra("positionMs", pos != null ? Math.round(pos * 1000.0) : 0L);
        sendAction(intent, true);
        call.resolve();
    }

    @PluginMethod
    public void loadAndPlay(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_LOAD_PLAY);
        intent.putExtra("url", call.getString("url", ""));
        intent.putExtra("title", call.getString("title", "Soundlex"));
        intent.putExtra("artist", call.getString("artist", ""));
        intent.putExtra("coverUrl", call.getString("coverUrl", ""));
        Double speed = call.getDouble("speed", 1.0);
        Integer reverb = call.getInt("reverb", 0);
        intent.putExtra("speed", speed != null ? speed.floatValue() : 1.0f);
        intent.putExtra("reverb", reverb != null ? reverb : 0);
        sendAction(intent, true);
        call.resolve();
    }

    @PluginMethod
    public void play(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_PLAY);
        sendAction(intent, false);
        call.resolve();
    }

    @PluginMethod
    public void pause(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_PAUSE);
        sendAction(intent, false);
        call.resolve();
    }

    @PluginMethod
    public void seek(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_SEEK);
        Double pos = call.getDouble("positionSec", 0.0);
        intent.putExtra("positionMs", pos != null ? Math.round(pos * 1000.0) : 0L);
        sendAction(intent, false);
        call.resolve();
    }

    @PluginMethod
    public void setEffect(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_SET_EFFECT);
        Double speed = call.getDouble("speed", 1.0);
        Integer reverb = call.getInt("reverb", 0);
        intent.putExtra("speed", speed != null ? speed.floatValue() : 1.0f);
        intent.putExtra("reverb", reverb != null ? reverb : 0);
        sendAction(intent, false);
        call.resolve();
    }

    @PluginMethod
    public void setEqBand(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_SET_EQ);
        Integer idx = call.getInt("index", -1);
        Double db = call.getDouble("db", 0.0);
        intent.putExtra("index", idx != null ? idx : -1);
        intent.putExtra("db", db != null ? db.floatValue() : 0f);
        sendAction(intent, false);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_STOP);
        sendAction(intent, false);
        call.resolve();
    }

    @PluginMethod
    public void minimizeApp(PluginCall call) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().moveTaskToBack(true);
                } catch (Exception ignored) {
                }
            });
        }
        call.resolve();
    }
}
