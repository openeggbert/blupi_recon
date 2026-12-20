// CNA port derivative of port/android/.../speedyblupi/EditionActivity.java (the SDL3 port's Android app); see cna_port/android/README.md.
package com.openeggbert.speedyblupi.cna;

import java.io.File;

// An edition with a program of its own (port/docs/EDITIONS.md): SDL's activity running that edition's
// library, in a process of its own (AndroidManifest.xml) so that each game has its own SDL state, with
// its import (SetupActivity.folderName) as the game data and a user folder of its own, so that a demo's
// saves never mix with the full game's.
abstract class EditionActivity extends BlupiActivity {
    abstract GameFolder.Kind kind();
    abstract String library();

    @Override
    protected String[] getLibraries() {
        return new String[] { "SDL3", library() };
    }

    @Override
    protected String[] getArguments() {
        return withFolders(SetupActivity.folderName(kind()), library(), kind());
    }
}
