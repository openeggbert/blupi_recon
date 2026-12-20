// CNA port derivative of port/android/.../speedyblupi/EggbertDemoActivity.java (the SDL3 port's Android app); see cna_port/android/README.md.
package com.openeggbert.speedyblupi.cna;

// The Speedy Eggbert Demo (eGames, 1999): libeggbert_demo.so (port/games/sb1/editions.cmake).
public class EggbertDemoActivity extends EditionActivity {
    @Override
    GameFolder.Kind kind() { return GameFolder.Kind.EGGBERT_DEMO; }

    @Override
    String library() { return "eggbert_demo"; }
}
