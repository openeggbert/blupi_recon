// CNA port derivative of port/android/.../speedyblupi/BlupiActivity.java (the SDL3 port's Android app); see cna_port/android/README.md.
package com.openeggbert.speedyblupi.cna;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.wifi.WifiManager;

import org.libsdl.app.SDLActivity;

// The game: SDL's activity (from CNA's SDL) running libmain.so (cna_port/cmake/programs.cmake). The game
// data is already in app storage (SetupActivity); its folder is passed on the command line.
//
// Development: the game's command-line options can be passed as one string,
//   adb shell am start -n com.openeggbert.speedyblupi.cna/.SetupActivity --es args "--verbose"
public class BlupiActivity extends SDLActivity {
    // Many devices drop broadcast packets in Wi-Fi power save: while the game is in the foreground it
    // holds a multicast lock, so LAN discovery queries reach a phone that hosts a session.
    private WifiManager.MulticastLock multicastLock;

    @Override
    protected void onResume() {
        super.onResume();
        WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifi != null && multicastLock == null) {
            multicastLock = wifi.createMulticastLock("speedyblupi-cna-lan-discovery");
            multicastLock.setReferenceCounted(false);
            multicastLock.acquire();
        }
    }

    @Override
    protected void onPause() {
        if (multicastLock != null) {
            multicastLock.release();
            multicastLock = null;
        }
        super.onPause();
    }

    // The server screen's click on a new room's ID (port/common/ui/address_screen.cpp, through
    // platform/host.cpp share_room): the system's share sheet with the ID, so that a player can send
    // it in a chat. Called by JNI from the game's thread.
    public void shareText(final String text) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, text);
                try {
                    startActivity(Intent.createChooser(send, null));
                } catch (ActivityNotFoundException e) {
                    // No app to share with: the ID is on the clipboard as well.
                }
            }
        });
    }

    @Override
    protected String[] getLibraries() {
        return new String[] { "SDL3", "main" };
    }

    // The development options (the "args" extra) only.
    protected String[] developmentArguments() {
        String args = getIntent() != null ? getIntent().getStringExtra("args") : null;
        if (args == null || args.trim().isEmpty()) return new String[0];
        return args.trim().split("\\s+");
    }

    // CNA port: the game data and the user folder are passed to the program (the SDL3 port's host found
    // files/game through SDL; the CNA host asks for them on the command line, cna_port/platform/host_cna.cpp).
    @Override
    protected String[] getArguments() {
        return withFolders(SetupActivity.folderName(GameFolder.Kind.SB1), "sb1", GameFolder.Kind.SB1);
    }

    protected String[] withFolders(String folder, String userFolder, GameFolder.Kind kind) {
        java.io.File data = new java.io.File(getFilesDir(), folder);
        java.io.File external = getExternalFilesDir(null);
        if (GameFolder.recognize(data) != kind && external != null &&
            GameFolder.recognize(new java.io.File(external, folder)) == kind) {
            data = new java.io.File(external, folder);   // development: data pushed with adb
        }
        java.io.File user = new java.io.File(getFilesDir(), userFolder);
        if (!user.isDirectory()) user.mkdirs();
        String[] development = developmentArguments();
        String[] args = new String[development.length + 4];
        args[0] = "--data";
        args[1] = data.getPath();
        args[2] = "--user";
        args[3] = user.getPath();
        System.arraycopy(development, 0, args, 4, development.length);
        return args;
    }
}
