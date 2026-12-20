// CNA port derivative of port/android/.../speedyblupi/Blupi2Activity.java (the SDL3 port's Android app); see cna_port/android/README.md.
package com.openeggbert.speedyblupi.cna;

import java.io.File;

// Speedy Blupi 2 / Speedy Eggbert 2: SDL's activity running libblupi2.so (port/games/sb2), in its
// own process (AndroidManifest.xml) so that each game has its own SDL state. Its game data is the
// import in files/game2 (SetupActivity). SDL's pref path is the same app folder for both games on
// Android, so SB2's saves and settings get their own user folder, files/sb2.
public class Blupi2Activity extends BlupiActivity {
    @Override
    protected String[] getLibraries() {
        return new String[] { "SDL3", "blupi2" };
    }

    @Override
    protected String[] getArguments() {
        return withFolders("game2", "sb2", GameFolder.Kind.SB2);
    }
}
