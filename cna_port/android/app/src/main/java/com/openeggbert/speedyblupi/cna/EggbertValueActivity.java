// CNA port derivative of port/android/.../speedyblupi/EggbertValueActivity.java (the SDL3 port's Android app); see cna_port/android/README.md.
package com.openeggbert.speedyblupi.cna;

// Speedy Eggbert SE Valueware (eGames, 1999): libeggbert_value.so (port/games/sb1/editions.cmake).
public class EggbertValueActivity extends EditionActivity {
    @Override
    GameFolder.Kind kind() { return GameFolder.Kind.EGGBERT_VALUE; }

    @Override
    String library() { return "eggbert_value"; }
}
