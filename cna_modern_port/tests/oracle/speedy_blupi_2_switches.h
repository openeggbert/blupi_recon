// As the port's port_switches.h for the second game, but for Speedy Blupi 2:
// the port compiles all editions as Speedy Eggbert 2 and chooses while it runs.
#ifndef SPEEDY_BLUPI_2_SWITCHES_H
#define SPEEDY_BLUPI_2_SWITCHES_H
extern "C" const char* blupi_version_text(void);
#define _EGAMES 0
#define VERSION_TEXT (blupi_version_text())
// SB2 en/de/fr differ only in resources, never in help layout or glyphs.
#define LANGUAGE_DE 0
#define LANGUAGE_ACCENTS 0
#define LANGUAGE_ES 0
#define LANGUAGE_PT 0
#include "def.h"
#undef REQUIRE_CD
#define REQUIRE_CD 0
#endif
