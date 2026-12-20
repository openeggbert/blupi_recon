# CNA port tests (cna_port/README.md, "Tests"). Labels:
#   cna_unit     no game data
#   cna_golden   the SDL3 port's golden traces (port/tests/golden, read only), replayed headless by the CNA
#                programs with the SDL3 port's own check scripts (port/tests/*.cmake, unchanged; never
#                with UPDATE, so nothing in port/ is ever written)
#   cna_target   one test per targets.json target: its data recognised (edition, language), title, attract
#   cna_crossport  the CNA and SDL3 programs give the same screen (screenshots byte for byte), per target
#   cna_window   presentation through each renderer in a real window, read back and compared with the
#                uploaded frame (--cna-present-check); run them on a private display:
#                ../libcna/cna/tools/platform/run_gpu_tests_private.sh build/cna-linux -L cna_window
#
# Game data: build/cna-data/<target> folders (build/cna-data/README.txt); never packaged.

set(BLUPI_CNA_TEST_DATA "${BLUPI_REPO}/build/cna-data" CACHE PATH "Per-target game data folders (build/cna-data)")
set(BLUPI_CNA_SDL3_BUILD "${BLUPI_REPO}/build/port-linux" CACHE PATH "An SDL3 port build, for the cross-port screenshots")
set(PT ${BLUPI_PORT}/tests)
set(golden ${PT}/golden)
set(D ${BLUPI_CNA_TEST_DATA})

# --- Unit tests -------------------------------------------------------------------------------------------
add_executable(cna_test_wav_pcm test_wav_pcm.cpp ${BLUPI_CNA_DIR}/platform/wav_pcm.cpp)
target_include_directories(cna_test_wav_pcm PRIVATE ${BLUPI_CNA_DIR}/platform)
add_test(NAME cna_wav_pcm COMMAND cna_test_wav_pcm)
add_executable(cna_test_touch test_touch.cpp ${BLUPI_CNA_DIR}/platform/touch_cna.cpp)
target_include_directories(cna_test_touch PRIVATE ${BLUPI_CNA_DIR}/platform)
add_test(NAME cna_touch COMMAND cna_test_touch)
add_executable(cna_test_identity test_identity.cpp)
add_test(NAME cna_identity COMMAND cna_test_identity $<TARGET_FILE:blupi-cna> $<TARGET_FILE:blupi2-cna>)
add_test(NAME cna_list_renderers COMMAND blupi-cna --list-renderers)
set_tests_properties(cna_list_renderers PROPERTIES PASS_REGULAR_EXPRESSION "SOFTWARE")
# The frame conversion's cost (README, "Presentation cost"): a measurement, not a gate.
add_executable(cna_bench_present bench_present.cpp)
add_test(NAME cna_bench_present COMMAND cna_bench_present)
set_tests_properties(cna_wav_pcm cna_touch cna_identity cna_list_renderers cna_bench_present
    PROPERTIES LABELS cna_unit)

# cna_bugs.md CNA-1: SOFTWARE presenting into a caller window (run on a private display).
add_executable(cna_repro_software_window repro_software_window.cpp)
target_link_libraries(cna_repro_software_window PRIVATE blupi_cna_runtime)
set_target_properties(cna_repro_software_window PROPERTIES CXX_STANDARD 23)
foreach(renderer SOFTWARE OPENGLES3)
    add_test(NAME cna_repro_window_${renderer}
        COMMAND ${CMAKE_CURRENT_SOURCE_DIR}/repro_software_window.sh $<TARGET_FILE:cna_repro_software_window> ${renderer}
            ${CMAKE_CURRENT_BINARY_DIR}/repro_${renderer})
    set_tests_properties(cna_repro_window_${renderer} PROPERTIES LABELS cna_repro RUN_SERIAL TRUE
        ENVIRONMENT "SDL_AUDIO_DRIVER=dummy")
endforeach()

if(NOT EXISTS "${D}/sb1-blupi-us/DATA")
    message(STATUS "CNA port tests: no game data in ${D}; only the unit tests are registered")
    return()
endif()

# --- The SDL3 port's golden traces, replayed by the CNA programs ----------------------------------------------
function(cna_golden name exe data every args script golden_file)
    add_test(NAME cna_golden_${name}
        COMMAND ${CMAKE_COMMAND} -DEXE=$<TARGET_FILE:${exe}> -DDATA=${data}
            -DWORK=${CMAKE_CURRENT_BINARY_DIR}/golden_${name} -DGOLDEN=${golden_file} -DEVERY=${every}
            "-DARGS=${args}" -DUPDATE=OFF ${ARGN} -P ${PT}/${script})
    set_tests_properties(cna_golden_${name} PROPERTIES LABELS cna_golden)
endfunction()

# Speedy Blupi 1 (US), in the SDL3 port's modes: native, historical SetDecor, re-rendered, presented at the
# display rate, interpolated, widescreen.
foreach(s attract16:10:--color~16~--frames~7500 attract8:10:--color~8~--frames~7500
          tour16:5:--color~16~--frames~800~--input~${golden}/tour.input
          tour8:5:--color~8~--frames~800~--input~${golden}/tour.input
          editor16:5:--color~16~--frames~360~--input~${golden}/editor.input
          editor8:5:--color~8~--frames~360~--input~${golden}/editor.input
          effects16:5:--color~16~--frames~520~--input~${golden}/effects.input~--probe~${golden}/effects.probe
          effects8:5:--color~8~--frames~520~--input~${golden}/effects.input~--probe~${golden}/effects.probe)
    string(REPLACE ":" ";" parts "${s}")
    list(GET parts 0 name)
    list(GET parts 1 every)
    list(GET parts 2 args)
    string(REPLACE "~" " " args "${args}")
    set(g ${golden}/${name}.trace)
    cna_golden(${name} blupi-cna ${D}/sb1-blupi-us ${every} "${args}" golden_check.cmake ${g})
    cna_golden(${name}_reference blupi-cna ${D}/sb1-blupi-us ${every} "--reference ${args}" golden_check.cmake ${g})
    cna_golden(${name}_present blupi-cna ${D}/sb1-blupi-us ${every} "--present-repeat 3 ${args}" golden_check.cmake ${g})
    cna_golden(${name}_interp blupi-cna ${D}/sb1-blupi-us ${every} "--interpolate --check-view --present-repeat 3 ${args}" golden_check.cmake ${g})
    cna_golden(${name}_wide blupi-cna ${D}/sb1-blupi-us ${every} "--wide 16:9 --interpolate --check-view --present-repeat 3 ${args}" golden_check.cmake ${g})
endforeach()
# German: the tour with --language de, and with the German installation recognised by its executable.
cna_golden(tour16_de blupi-cna ${D}/sb1-blupi-us 5 "--color 16 --frames 800 --input ${golden}/tour.input --language de"
    golden_check.cmake ${golden}/tour16_de.trace)
cna_golden(tour16_de_installed blupi-cna ${D}/sb1-blupi-de 5 "--color 16 --frames 800 --input ${golden}/tour.input"
    golden_check.cmake ${golden}/tour16_de.trace)
# The Display options screen (the CNA derivative of options_screen.cpp; the label differs only in the
# presented overlay, not in the game's screen).
cna_golden(options16 blupi-cna ${D}/sb1-blupi-us 5
    "--color 16 --frames 800 --input ${golden}/tour.input --input ${golden}/options_baseline.input"
    golden_check.cmake ${golden}/options16.trace)
# (As the SDL3 port's test: the state only -- the cursor, part of the screen hash, follows the clicks.)
cna_golden(options16_screen blupi-cna ${D}/sb1-blupi-us 5
    "--color 16 --frames 800 --input ${golden}/tour.input --input ${golden}/options.input --present-repeat 1"
    golden_check.cmake ${golden}/options16.trace -DSTATE_ONLY=ON)
# Speedy Eggbert 1.
cna_golden(eggbert_attract16 blupi-cna ${D}/sb1-eggbert-en 10 "--color 16 --frames 7500" golden_check.cmake
    ${golden}/eggbert_attract16.trace)
# Every frame's rendering commands replayed on a second device, and the scene against CDecor::Build.
foreach(depth 16 8)
    add_test(NAME cna_commands_tour${depth} COMMAND blupi-cna --headless --data ${D}/sb1-blupi-us
        --user ${CMAKE_CURRENT_BINARY_DIR}/commands_t${depth} --color ${depth} --frames 800
        --input ${golden}/tour.input --check-commands)
    add_test(NAME cna_scene_editor${depth} COMMAND blupi-cna --headless --data ${D}/sb1-blupi-us
        --user ${CMAKE_CURRENT_BINARY_DIR}/scene_e${depth} --color ${depth} --frames 360
        --input ${golden}/editor.input --check-scene)
    set_tests_properties(cna_commands_tour${depth} cna_scene_editor${depth} PROPERTIES LABELS cna_golden)
endforeach()

# Speedy Blupi 2 and Speedy Eggbert 2: attract (every shipped demo and the wrap), the menu tour (pause,
# resume, goodbye or direct quit) and the editor (a user mission saved, read back and play-tested).
foreach(edition eggbert blupi)
    if(edition STREQUAL "eggbert")
        set(sb2_data ${D}/sb2-eggbert-en)
    else()
        set(sb2_data ${D}/sb2-blupi-en)
    endif()
    foreach(depth 8 16)
        set(name sb2_${edition}_attract${depth})
        cna_golden(${name} blupi2-cna ${sb2_data} 10 "--color ${depth} --frames 8000" sb2_golden.cmake
            ${golden}/${name}.trace)
        foreach(scenario tour editor)
            set(name sb2_${edition}_${scenario}${depth})
            cna_golden(${name} blupi2-cna ${sb2_data} 5
                "--color ${depth} --frames 260 --input ${golden}/sb2_${scenario}.input" sb2_menu.cmake
                ${golden}/${name}.trace -DSCENARIO=${scenario} -DEDITION=${edition})
        endforeach()
    endforeach()
endforeach()

# The edition programs: the SDL3 port's attract goldens at the depths each edition has.
foreach(e eggbert-demo:8 eggbert-value:16 eggbert-value:8 blupi-demo:8)
    string(REPLACE ":" ";" parts "${e}")
    list(GET parts 0 edition)
    list(GET parts 1 depth)
    cna_golden(${edition}_attract${depth} ${edition}-cna ${D}/sb1-${edition} 10 "--color ${depth} --frames 7500"
        golden_check.cmake ${golden}/${edition}_attract${depth}.trace)
endforeach()

# --- One test per targets.json target -------------------------------------------------------------------------
# program : data folder : edition : language pack code expected from the installed executable
set(cna_targets
    "sb1/blupi/us:blupi-cna:sb1-blupi-us:blupi:us"
    "sb1/blupi/de:blupi-cna:sb1-blupi-de:blupi:de"
    "sb1/blupi/fr:blupi-cna:sb1-blupi-fr:blupi:fr"
    "sb1/blupi/demo:blupi-demo-cna:sb1-blupi-demo:blupi:us"
    "sb1/eggbert/en:blupi-cna:sb1-eggbert-en:eggbert:en"
    "sb1/eggbert/de:blupi-cna:sb1-eggbert-de:eggbert:de"
    "sb1/eggbert/es:blupi-cna:sb1-eggbert-es:eggbert:es"
    "sb1/eggbert/fr:blupi-cna:sb1-eggbert-fr:eggbert:fr"
    "sb1/eggbert/it:blupi-cna:sb1-eggbert-it:eggbert:it"
    "sb1/eggbert/pt:blupi-cna:sb1-eggbert-pt:eggbert:pt"
    "sb1/eggbert/demo:eggbert-demo-cna:sb1-eggbert-demo:eggbert:en"
    "sb1/eggbert/value:eggbert-value-cna:sb1-eggbert-value:eggbert:en"
    "sb2/blupi/en:blupi2-cna:sb2-blupi-en:blupi:en"
    "sb2/blupi/de:blupi2-cna:sb2-blupi-de:blupi:de"
    "sb2/blupi/fr:blupi2-cna:sb2-blupi-fr:blupi:fr"
    "sb2/eggbert/en:blupi2-cna:sb2-eggbert-en:eggbert:en")
foreach(t ${cna_targets})
    string(REPLACE ":" ";" parts "${t}")
    list(GET parts 0 target)
    list(GET parts 1 exe)
    list(GET parts 2 folder)
    list(GET parts 3 edition)
    list(GET parts 4 code)
    string(REPLACE "/" "_" id "${target}")
    add_test(NAME cna_target_${id}
        COMMAND ${CMAKE_COMMAND} -DEXE=$<TARGET_FILE:${exe}> -DDATA=${D}/${folder} -DEDITION=${edition}
            -DCODE=${code} -DWORK=${CMAKE_CURRENT_BINARY_DIR}/target_${id} -P ${CMAKE_CURRENT_SOURCE_DIR}/cna_target.cmake)
    set_tests_properties(cna_target_${id} PROPERTIES LABELS cna_target)
    # The same screens as the SDL3 port's program, at 16 and 8 bits (the demos have 8 only).
    set(sdl3_exe "${BLUPI_CNA_SDL3_BUILD}/${exe}")
    string(REPLACE "-cna" "-sdl3" sdl3_exe "${sdl3_exe}")
    if(EXISTS "${sdl3_exe}")
        add_test(NAME cna_crossport_${id}
            COMMAND ${CMAKE_COMMAND} -DCNA=$<TARGET_FILE:${exe}> -DSDL3=${sdl3_exe} -DDATA=${D}/${folder}
                -DWORK=${CMAKE_CURRENT_BINARY_DIR}/crossport_${id} -P ${CMAKE_CURRENT_SOURCE_DIR}/cna_crossport.cmake)
        set_tests_properties(cna_crossport_${id} PROPERTIES LABELS cna_crossport)
    endif()
endforeach()

# --- Presentation through every renderer, in a window ---------------------------------------------------------
# 1:1 sizes, so that the back buffer must hold the uploaded frame exactly: the faithful 640x480 frame, a
# 16:9 view (854x480) and 2x higher-resolution images (1280x960). HEADLESS and STUB have no pixels to read
# back: they must run the same frames without error.
foreach(renderer ${CNA_GRAPHICS_RENDERERS})
    foreach(mode faithful16:--color~16 faithful8:--color~8 wide:--color~16~--wide~854 hd2:--color~16~--hd-scale~2~--scale~2
                 interp:--color~16~--interpolate~--present~display)
        string(REPLACE ":" ";" parts "${mode}")
        list(GET parts 0 name)
        list(GET parts 1 args)
        string(REPLACE "~" " " args "${args}")
        if(name STREQUAL "hd2")
            set(scale "")
        else()
            set(scale "--scale 1")
        endif()
        add_test(NAME cna_window_${renderer}_${name}
            COMMAND ${CMAKE_COMMAND} -DEXE=$<TARGET_FILE:blupi-cna> -DDATA=${D}/sb1-blupi-us -DRENDERER=${renderer}
                "-DARGS=${scale} ${args}" -DWORK=${CMAKE_CURRENT_BINARY_DIR}/window_${renderer}_${name}
                -P ${CMAKE_CURRENT_SOURCE_DIR}/cna_window.cmake)
        set_tests_properties(cna_window_${renderer}_${name} PROPERTIES LABELS cna_window RUN_SERIAL TRUE
            ENVIRONMENT "SDL_AUDIO_DRIVER=dummy")
    endforeach()
    add_test(NAME cna_window_${renderer}_sb2
        COMMAND ${CMAKE_COMMAND} -DEXE=$<TARGET_FILE:blupi2-cna> -DDATA=${D}/sb2-eggbert-en -DRENDERER=${renderer}
            "-DARGS=--scale 1 --color 16" -DWORK=${CMAKE_CURRENT_BINARY_DIR}/window_${renderer}_sb2
            -P ${CMAKE_CURRENT_SOURCE_DIR}/cna_window.cmake)
    set_tests_properties(cna_window_${renderer}_sb2 PROPERTIES LABELS cna_window RUN_SERIAL TRUE
        ENVIRONMENT "SDL_AUDIO_DRIVER=dummy")
endforeach()

# What each renderer with a window shows on the X display: the window's pixels captured from the X server
# must be the program's own frame (tests/window_visible.sh; needs xwd, xdotool and ImageMagick).
foreach(renderer ${CNA_GRAPHICS_RENDERERS})
    if(renderer MATCHES "^(HEADLESS|STUB)$")
        continue()   # no window, no pixels
    endif()
    add_test(NAME cna_window_visible_${renderer}
        COMMAND ${CMAKE_CURRENT_SOURCE_DIR}/window_visible.sh $<TARGET_FILE:blupi-cna> ${D}/sb1-blupi-us ${renderer}
            ${CMAKE_CURRENT_BINARY_DIR}/visible_${renderer})
    set_tests_properties(cna_window_visible_${renderer} PROPERTIES LABELS cna_window RUN_SERIAL TRUE
        ENVIRONMENT "SDL_AUDIO_DRIVER=dummy")
endforeach()
