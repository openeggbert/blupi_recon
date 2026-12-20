# The five CNA programs (cna_port/README.md, "Programs"), built the way the SDL3 port builds its own
# (port/CMakeLists.txt, port/games/sb1/editions.cmake, port/games/sb2/CMakeLists.txt) from the same
# files, with the CNA host instead of the SDL3 host:
#
#   blupi-cna          Speedy Blupi 1 (us, de, fr) and Speedy Eggbert 1 (en, de, es, fr, it, pt)
#   eggbert-demo-cna   Speedy Eggbert Demo                (src/ + games/sb1-eggbert-demo)
#   eggbert-value-cna  Speedy Eggbert SE Valueware        (src/ + games/sb1-eggbert-value)
#   blupi-demo-cna     Speedy Blupi Demo, June 1998       (games/sb1-blupi-demo/src)
#   blupi2-cna         Speedy Blupi 2 (en, de, fr) and Speedy Eggbert 2 (en)
#
# On Android each is a shared library its own activity loads (libmain.so, libeggbert_demo.so,
# libeggbert_value.so, libblupi_demo.so, libblupi2.so), as in the SDL3 port.

set(BLUPI_GAME_DIR ${BLUPI_PORT}/games/sb1)
set(BLUPI_SOUNDFONT_FILE ${BLUPI_PORT}/third_party/generaluser-gs/GeneralUser-GS.sf2)
set(BLUPI_SB2_GAME ${BLUPI_PORT}/games/sb2)
set(BLUPI_GENERATED ${CMAKE_CURRENT_BINARY_DIR}/generated)
file(MAKE_DIRECTORY ${BLUPI_GENERATED})

# --- Multiplayer transport (port/common/net, unchanged; pinned ENet from port/third_party) -------------
add_library(blupi_cna_enet STATIC
    ${BLUPI_PORT}/third_party/enet/callbacks.c ${BLUPI_PORT}/third_party/enet/compress.c
    ${BLUPI_PORT}/third_party/enet/host.c ${BLUPI_PORT}/third_party/enet/list.c
    ${BLUPI_PORT}/third_party/enet/packet.c ${BLUPI_PORT}/third_party/enet/peer.c
    ${BLUPI_PORT}/third_party/enet/protocol.c ${BLUPI_PORT}/third_party/enet/unix.c
    ${BLUPI_PORT}/third_party/enet/win32.c)
target_include_directories(blupi_cna_enet PUBLIC ${BLUPI_PORT}/third_party/enet/include)
if(WIN32)
    target_link_libraries(blupi_cna_enet PUBLIC ws2_32 winmm)
else()
    target_compile_definitions(blupi_cna_enet PRIVATE HAS_FCNTL=1 HAS_POLL=1 HAS_GETADDRINFO=1
        HAS_GETNAMEINFO=1 HAS_INET_PTON=1 HAS_INET_NTOP=1 HAS_SOCKLEN_T=1)
endif()
add_library(blupi_cna_net STATIC
    ${BLUPI_COMMON}/net/session.cpp ${BLUPI_COMMON}/net/game_protocol.cpp ${BLUPI_COMMON}/net/relay.cpp
    ${BLUPI_COMMON}/net/websocket.cpp ${BLUPI_COMMON}/net/tls.cpp ${BLUPI_COMMON}/net/keepalive.cpp)
target_include_directories(blupi_cna_net PUBLIC ${BLUPI_COMMON})
target_link_libraries(blupi_cna_net PRIVATE blupi_cna_enet)
if(EMSCRIPTEN)
    target_link_options(blupi_cna_net INTERFACE -lwebsocket.js)
endif()
# wss:// on the desktop and Android: Mbed TLS 3.6.7 from its release archive, as the SDL3 port uses it
# (port/third_party/README.md). Without a source tree the programs refuse wss:// addresses.
if(NOT EMSCRIPTEN)
    set(_mbedtls_default "")
    foreach(_candidate "${BLUPI_REPO}/build/third_party/mbedtls-3.6.7" "$ENV{HOME}/deps/mbedtls-3.6.7")
        if(NOT _mbedtls_default AND EXISTS "${_candidate}/library/ssl_tls.c")
            set(_mbedtls_default "${_candidate}")
        endif()
    endforeach()
    set(BLUPI_MBEDTLS_SOURCE_DIR "${_mbedtls_default}" CACHE PATH "Mbed TLS 3.6.7 source tree, for wss://")
    if(BLUPI_MBEDTLS_SOURCE_DIR AND EXISTS "${BLUPI_MBEDTLS_SOURCE_DIR}/library/ssl_tls.c")
        file(STRINGS "${BLUPI_MBEDTLS_SOURCE_DIR}/include/mbedtls/build_info.h" _mbedtls_version
            REGEX "#define MBEDTLS_VERSION_STRING +\"")
        if(NOT _mbedtls_version MATCHES "\"3.6.7\"")
            message(FATAL_ERROR "${BLUPI_MBEDTLS_SOURCE_DIR} is not Mbed TLS 3.6.7")
        endif()
        file(GLOB _mbedtls_sources "${BLUPI_MBEDTLS_SOURCE_DIR}/library/*.c")
        add_library(blupi_cna_mbedtls STATIC ${_mbedtls_sources})
        target_include_directories(blupi_cna_mbedtls SYSTEM PUBLIC "${BLUPI_MBEDTLS_SOURCE_DIR}/include"
            PRIVATE "${BLUPI_MBEDTLS_SOURCE_DIR}/library")
        if(WIN32)
            target_link_libraries(blupi_cna_mbedtls PUBLIC bcrypt ws2_32)
            target_link_libraries(blupi_cna_net PRIVATE crypt32)
        endif()
        target_link_libraries(blupi_cna_net PRIVATE blupi_cna_mbedtls)
        target_compile_definitions(blupi_cna_net PRIVATE BLUPI_TLS=1)
        message(STATUS "CNA port: wss:// with Mbed TLS from ${BLUPI_MBEDTLS_SOURCE_DIR}")
    else()
        message(STATUS "CNA port: no Mbed TLS 3.6.7 source tree; built without wss://")
    endif()
endif()

# --- The SDL3 port's software reference renderer (unchanged) ---------------------------------------------
add_library(blupi_cna_render STATIC
    ${BLUPI_COMMON}/render/bmp.cpp ${BLUPI_COMMON}/render/display_capture.cpp
    ${BLUPI_COMMON}/render/device.cpp ${BLUPI_COMMON}/render/surface.cpp
    ${BLUPI_COMMON}/render/scaled.cpp ${BLUPI_COMMON}/render/hd_pack.cpp)
target_include_directories(blupi_cna_render PUBLIC ${BLUPI_COMMON})

# --- The CNA host: implements port/common/platform's interface (host.h, audio.h, music.h, track.h) -----
# The SDL-free parts of port/common/platform (vfs, cursor images, language packs) are compiled unchanged;
# the SDL files (host, audio, music, track, touch, icon, entry) are replaced by platform/*.
# Two parts: the files that need no CNA (the SDL3 port's SDL-free platform files compiled unchanged, and the
# CNA host's own plain C++) keep the SDL3 port's language level, C++17 (vfs.cpp relies on C++17's
# u8string); the files on CNA's API are C++23, as CNA's headers require. One static library holds both.
add_library(blupi_cna_platform_plain OBJECT
    platform/music_cna.cpp
    platform/track_cna.cpp
    platform/touch_cna.cpp
    platform/wav_pcm.cpp
    ${BLUPI_COMMON}/platform/vfs.cpp
    ${BLUPI_COMMON}/platform/cursor.cpp
    ${BLUPI_COMMON}/platform/language.cpp)
target_include_directories(blupi_cna_platform_plain PRIVATE ${BLUPI_COMMON} ${BLUPI_CNA_DIR}/platform ${BLUPI_PORT}
    ${BLUPI_GENERATED})
add_library(blupi_cna_platform STATIC
    platform/host_cna.cpp
    platform/cna_game.cpp
    platform/capture_platform.cpp
    platform/audio_cna.cpp
    platform/renderer_choice.cpp
    $<TARGET_OBJECTS:blupi_cna_platform_plain>)
target_include_directories(blupi_cna_platform PUBLIC ${BLUPI_COMMON}
    PRIVATE ${BLUPI_CNA_DIR}/platform ${BLUPI_PORT} ${BLUPI_GENERATED})
target_link_libraries(blupi_cna_platform PUBLIC blupi_cna_render PRIVATE blupi_cna_runtime)
# CNA's headers need its own language level; the game code that links this library does not see them.
set_target_properties(blupi_cna_platform PROPERTIES CXX_STANDARD 23)
target_compile_definitions(blupi_cna_platform PRIVATE BLUPI_CNA_COMMIT="${BLUPI_CNA_COMMIT}"
    BLUPI_PORT_VERSION="${BLUPI_CNA_VERSION}")
set_source_files_properties(platform/track_cna.cpp PROPERTIES COMPILE_OPTIONS "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-w>")
if(ANDROID)
    target_link_libraries(blupi_cna_platform PRIVATE log)
endif()
# The original programs' cursors (src/res/*.cur) for port/common/platform/cursor.cpp, embedded with the
# SDL3 port's own script.
foreach(cursor arrow cursor1 arrowup arrowdow arrowlef arrowrig arrowul arrowur arrowdl arrowdr wait empty)
    set(in ${BLUPI_HIST_SRC}/res/${cursor}.cur)
    set(out ${BLUPI_GENERATED}/cursor_${cursor}.inc)
    add_custom_command(OUTPUT ${out}
        COMMAND ${CMAKE_COMMAND} -DIN=${in} -DOUT=${out} -P ${BLUPI_PORT}/cmake/embed_bytes.cmake
        DEPENDS ${in} ${BLUPI_PORT}/cmake/embed_bytes.cmake
        COMMENT "Embedding src/res/${cursor}.cur")
    target_sources(blupi_cna_platform_plain PRIVATE ${out})
endforeach()
# The window icon on systems without executable resources (the SDL3 port's res/icon.png).
set(BLUPI_ICON_INC ${BLUPI_GENERATED}/icon_png.inc)
add_custom_command(OUTPUT ${BLUPI_ICON_INC}
    COMMAND ${CMAKE_COMMAND} -DIN=${BLUPI_PORT}/res/icon.png -DOUT=${BLUPI_ICON_INC}
            -P ${BLUPI_PORT}/cmake/embed_bytes.cmake
    DEPENDS ${BLUPI_PORT}/res/icon.png ${BLUPI_PORT}/cmake/embed_bytes.cmake
    COMMENT "Embedding port/res/icon.png")
target_sources(blupi_cna_platform PRIVATE ${BLUPI_ICON_INC})

# --- Launcher (port/common/app, unchanged) and the CNA programs' identity --------------------------------
add_library(blupi_cna_app STATIC ${BLUPI_COMMON}/app/launcher.cpp app/identity.cpp)
target_include_directories(blupi_cna_app PUBLIC ${BLUPI_COMMON} PRIVATE ${BLUPI_COMMON}/compat/include)
target_compile_definitions(blupi_cna_app PRIVATE BLUPI_PORT_VERSION="${BLUPI_CNA_VERSION}")
target_link_libraries(blupi_cna_app PUBLIC blupi_cna_platform blupi_cna_net)

# The game adapters call blupi::app::Run; in the CNA programs that name is CnaRun (app/identity.cpp),
# which gives the program its CNA name, settings file and user folder and then calls the launcher.
set_source_files_properties(${BLUPI_GAME_DIR}/game/main.cpp ${BLUPI_SB2_GAME}/game/main.cpp
    PROPERTIES COMPILE_DEFINITIONS "Run=CnaRun")

# --- Built-in language packs (port/languages, port/games/sb2/languages) ----------------------------------
function(blupi_cna_embed_packs OUT)
    set(files ${ARGN})
    list(SORT files)
    string(REPLACE ";" "|" arg "${files}")
    add_custom_command(OUTPUT ${OUT}
        COMMAND ${CMAKE_COMMAND} "-DFILES=${arg}" -DOUT=${OUT} -P ${BLUPI_PORT}/cmake/embed_packs.cmake
        DEPENDS ${files} ${BLUPI_PORT}/cmake/embed_packs.cmake
        COMMENT "Embedding language packs ${OUT}"
        VERBATIM)
endfunction()
file(GLOB BLUPI_SB1_PACKS CONFIGURE_DEPENDS ${BLUPI_PORT}/languages/*.txt)
set(BLUPI_SB1_PACK_INC ${BLUPI_GENERATED}/language_packs.inc)
blupi_cna_embed_packs(${BLUPI_SB1_PACK_INC} ${BLUPI_SB1_PACKS})
file(GLOB BLUPI_SB2_PACKS CONFIGURE_DEPENDS ${BLUPI_SB2_GAME}/languages/*.txt)
set(BLUPI_SB2_PACK_INC ${BLUPI_GENERATED}/sb2_language_packs.inc)
blupi_cna_embed_packs(${BLUPI_SB2_PACK_INC} ${BLUPI_SB2_PACKS})

# --- The historical compile context (as port/CMakeLists.txt's blupi_hist_context) ------------------------
function(blupi_cna_hist_context NAME TREE SWITCHES EXTRA_INCLUDE)
    set(case_dir ${CMAKE_CURRENT_BINARY_DIR}/compat_case_${NAME})
    file(MAKE_DIRECTORY ${case_dir})
    if(NOT CMAKE_HOST_WIN32)
        file(WRITE ${case_dir}/Windows.h "#include \"${BLUPI_COMMON}/compat/include/windows.h\"\n")
        file(WRITE ${case_dir}/DEF.H "#include \"${TREE}/def.h\"\n")
    endif()
    add_library(${NAME} INTERFACE)
    target_include_directories(${NAME} BEFORE INTERFACE ${BLUPI_COMMON}/compat/include ${case_dir} ${TREE}
        ${EXTRA_INCLUDE})
    if(MSVC)
        target_compile_options(${NAME} INTERFACE /FI${BLUPI_COMMON}/compat/include/port_forced.h
            /FI${SWITCHES} /permissive /Zc:forScope- /W0)
    else()
        # As the SDL3 port: MSVC's signed char and leniencies for the historical code.
        target_compile_options(${NAME} INTERFACE
            "SHELL:-include ${BLUPI_COMMON}/compat/include/port_forced.h"
            "SHELL:-include ${SWITCHES}"
            -fno-strict-aliasing -fwrapv -fsigned-char -w
            $<$<CXX_COMPILER_ID:GNU>:-fpermissive>
            $<$<CXX_COMPILER_ID:Clang,AppleClang>:-fms-extensions>)
    endif()
endfunction()
function(blupi_cna_hist_objects NAME CONTEXT)
    add_library(${NAME} OBJECT ${ARGN})
    target_link_libraries(${NAME} PRIVATE ${CONTEXT})
    if(MSVC)
        target_compile_options(${NAME} PRIVATE /source-charset:.1252 /execution-charset:.1252
            /FI${BLUPI_COMMON}/compat/include/port_hist_stdio.h)
    else()
        target_compile_options(${NAME} PRIVATE
            $<$<CXX_COMPILER_ID:GNU>:-finput-charset=CP1252>
            $<$<CXX_COMPILER_ID:GNU>:-fexec-charset=CP1252>
            "SHELL:-include ${BLUPI_COMMON}/compat/include/port_hist_stdio.h")
    endif()
endfunction()

# The program target: an executable, or on Android the shared library its activity loads.
function(blupi_cna_program NAME LIBRARY GAME_LIB)
    if(ANDROID)
        add_library(${NAME} SHARED platform/entry_cna.cpp)
        set_target_properties(${NAME} PROPERTIES OUTPUT_NAME ${LIBRARY})
    else()
        add_executable(${NAME} platform/entry_cna.cpp)
        set_target_properties(${NAME} PROPERTIES OUTPUT_NAME ${NAME} RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR})
    endif()
    target_link_libraries(${NAME} PRIVATE ${GAME_LIB} blupi_cna_runtime)
    target_include_directories(${NAME} PRIVATE ${BLUPI_CNA_DIR}/platform ${BLUPI_COMMON})
    set_target_properties(${NAME} PROPERTIES CXX_STANDARD 23)
    if(EMSCRIPTEN)
        include(${BLUPI_CNA_DIR}/cmake/web_link.cmake)
        blupi_cna_web_link(${NAME})
        # CNA's browser link contract for WebGL 2 (exactly version 2; cmake/RendererSelection.cmake).
        cna_apply_emscripten_renderer_link_contract(${NAME})
    endif()
    if(APPLE)
        # An application bundle (CNA's helper; on macOS with CNA_APPLE_BUNDLE_MACOS_EXECUTABLES), the
        # SoundFont among its resources (the launcher looks next to the program), and on iOS the CNA
        # port's own Info.plist (cna_port/apple).
        cna_apple_configure_bundle(${NAME})
        if(EXISTS "${BLUPI_SOUNDFONT_FILE}")
            target_sources(${NAME} PRIVATE "${BLUPI_SOUNDFONT_FILE}")
            set_source_files_properties("${BLUPI_SOUNDFONT_FILE}" PROPERTIES MACOSX_PACKAGE_LOCATION Resources)
        endif()
        if(IOS OR CMAKE_SYSTEM_NAME STREQUAL "iOS")
            set_target_properties(${NAME} PROPERTIES MACOSX_BUNDLE_INFO_PLIST ${BLUPI_CNA_DIR}/apple/Info.iOS.plist.in
                MACOSX_BUNDLE_BUNDLE_NAME "${NAME}")
        endif()
    endif()
    if(WIN32 AND NOT MSVC)
        # One self-contained executable (the GCC runtimes linked in), as the SDL3 port's.
        target_link_options(${NAME} PRIVATE -static-libgcc -static-libstdc++)
    endif()
    if(WIN32 AND NOT ANDROID)
        # CNA's SDL and renderer runtime DLLs next to the program (CNA's cna_deploy_runtime).
        cna_deploy_runtime(${NAME})
    endif()
endfunction()

# --- Speedy Blupi 1 / Speedy Eggbert 1 and the three SB1-family editions ---------------------------------
set(BLUPI_SHARED_TU_NAMES button.cpp decblock.cpp decblupi.cpp decdesign.cpp decmove.cpp decnet.cpp
    decor.cpp dectables.cpp event.cpp jauge.cpp menu.cpp text.cpp)
set(BLUPI_CNA_SB1_SOURCES
    ${BLUPI_COMMON}/compat/src/win32.cpp
    ${BLUPI_COMMON}/compat/src/hist_stdio.cpp
    ${BLUPI_GAME_DIR}/game/main.cpp
    ${BLUPI_GAME_DIR}/game/misc.cpp
    ${BLUPI_GAME_DIR}/game/pixmap.cpp
    ${BLUPI_GAME_DIR}/game/sound.cpp
    ${BLUPI_GAME_DIR}/game/movie.cpp
    ${BLUPI_COMMON}/net/cnetwork.cpp
    ${BLUPI_GAME_DIR}/game/state_hash.cpp
    ${BLUPI_GAME_DIR}/game/scene.cpp
    ${BLUPI_GAME_DIR}/game/probe.cpp
    ${BLUPI_GAME_DIR}/game/end_of_tick.cpp
    ${BLUPI_GAME_DIR}/game/editor_wide.cpp
    ${BLUPI_CNA_DIR}/ui/options_screen.cpp
    ${BLUPI_COMMON}/ui/address_screen.cpp
    ${BLUPI_COMMON}/ui/settings.cpp
    ${BLUPI_COMMON}/ui/language_service.cpp)

# NAME: program; KEY: BLUPI_EDITION_KEY (0 the full game); TREE/OVERLAY: its historical source.
function(blupi_cna_sb1 NAME KEY TREE OVERLAY LIBRARY)
    if(NOT EXISTS ${TREE}/def.h OR (OVERLAY AND NOT EXISTS ${OVERLAY}))
        message(STATUS "${NAME}: edition sources not found; not built")
        return()
    endif()
    blupi_cna_hist_context(${NAME}_context ${TREE} ${BLUPI_GAME_DIR}/game/port_switches.h "")
    if(KEY GREATER 0)
        target_compile_definitions(${NAME}_context INTERFACE BLUPI_EDITION_KEY=${KEY})
    endif()
    set(tus)
    foreach(tu ${BLUPI_SHARED_TU_NAMES})
        if(OVERLAY AND EXISTS ${OVERLAY}/${tu})
            list(APPEND tus ${OVERLAY}/${tu})
        else()
            list(APPEND tus ${TREE}/${tu})
        endif()
    endforeach()
    blupi_cna_hist_objects(${NAME}_hist ${NAME}_context ${tus})
    add_library(${NAME}_game STATIC ${BLUPI_CNA_SB1_SOURCES} $<TARGET_OBJECTS:${NAME}_hist> ${BLUPI_SB1_PACK_INC})
    target_link_libraries(${NAME}_game PRIVATE ${NAME}_context PUBLIC blupi_cna_app)
    target_compile_definitions(${NAME}_game PRIVATE BLUPI_PORT_VERSION="${BLUPI_CNA_VERSION}")
    target_include_directories(${NAME}_game PRIVATE ${BLUPI_GAME_DIR} ${BLUPI_GENERATED})
    blupi_cna_program(${NAME} ${LIBRARY} ${NAME}_game)
endfunction()

blupi_cna_sb1(blupi-cna 0 ${BLUPI_HIST_SRC} "" main)
blupi_cna_sb1(eggbert-demo-cna 1 ${BLUPI_HIST_SRC} ${BLUPI_REPO}/games/sb1-eggbert-demo eggbert_demo)
blupi_cna_sb1(eggbert-value-cna 2 ${BLUPI_HIST_SRC} ${BLUPI_REPO}/games/sb1-eggbert-value eggbert_value)
blupi_cna_sb1(blupi-demo-cna 3 ${BLUPI_REPO}/games/sb1-blupi-demo/src "" blupi_demo)

# --- Speedy Blupi 2 / Speedy Eggbert 2 (its own source tree and headers; never SB1's context) ----------
set(BLUPI_SB2_SRC ${BLUPI_REPO}/games/sb2/src)
blupi_cna_hist_context(blupi2-cna_context ${BLUPI_SB2_SRC} ${BLUPI_SB2_GAME}/game/port_switches.h ${BLUPI_SB2_GAME})
set(_sb2_tus button decblock decblupi decdesign decmove decnet decor dectables jauge menu text)
list(TRANSFORM _sb2_tus APPEND .cpp)
list(TRANSFORM _sb2_tus PREPEND ${BLUPI_SB2_SRC}/)
# CEvent's two edition flows: the SDL3 port's derivative of games/sb2/src/event.cpp, unchanged.
blupi_cna_hist_objects(blupi2-cna_hist blupi2-cna_context ${_sb2_tus} ${BLUPI_SB2_GAME}/game/event.cpp)
target_include_directories(blupi2-cna_hist PRIVATE ${BLUPI_COMMON})
set(BLUPI_SB2_ICON_INC ${BLUPI_GENERATED}/sb2_icon_png.inc)
add_custom_command(OUTPUT ${BLUPI_SB2_ICON_INC}
    COMMAND ${CMAKE_COMMAND} -DIN=${BLUPI_SB2_GAME}/res/icon.png -DOUT=${BLUPI_SB2_ICON_INC}
            -P ${BLUPI_PORT}/cmake/embed_bytes.cmake
    DEPENDS ${BLUPI_SB2_GAME}/res/icon.png ${BLUPI_PORT}/cmake/embed_bytes.cmake
    COMMENT "Embedding port/games/sb2/res/icon.png")
add_library(blupi2-cna_game STATIC
    ${BLUPI_COMMON}/compat/src/win32.cpp ${BLUPI_COMMON}/compat/src/hist_stdio.cpp
    ${BLUPI_CNA_DIR}/ui/options_screen.cpp ${BLUPI_COMMON}/ui/address_screen.cpp ${BLUPI_COMMON}/ui/settings.cpp
    ${BLUPI_SB2_GAME}/game/editor_wide.cpp ${BLUPI_SB2_GAME}/game/scene.cpp ${BLUPI_SB2_GAME}/game/end_of_tick.cpp
    ${BLUPI_SB2_GAME}/game/main.cpp ${BLUPI_SB2_GAME}/game/pixmap.cpp ${BLUPI_SB2_GAME}/game/sound.cpp
    ${BLUPI_SB2_GAME}/game/misc.cpp ${BLUPI_SB2_GAME}/game/movie.cpp ${BLUPI_COMMON}/net/cnetwork.cpp
    ${BLUPI_SB2_GAME}/game/state_hash.cpp ${BLUPI_COMMON}/ui/language_service.cpp ${BLUPI_SB2_GAME}/game/probe.cpp
    ${BLUPI_SB2_GAME}/game/icon.cpp
    $<TARGET_OBJECTS:blupi2-cna_hist> ${BLUPI_SB2_ICON_INC} ${BLUPI_SB2_PACK_INC})
target_link_libraries(blupi2-cna_game PRIVATE blupi2-cna_context PUBLIC blupi_cna_app)
target_compile_definitions(blupi2-cna_game PRIVATE BLUPI_PORT_VERSION="${BLUPI_CNA_VERSION}")
target_include_directories(blupi2-cna_game PRIVATE ${BLUPI_GENERATED})
blupi_cna_program(blupi2-cna blupi2 blupi2-cna_game)

# The SoundFont for the music (the SDL3 port's GeneralUser GS submodule) next to the programs.
if(EXISTS ${BLUPI_SOUNDFONT_FILE} AND NOT ANDROID AND NOT EMSCRIPTEN AND NOT APPLE)
    add_custom_target(blupi_cna_soundfont ALL
        COMMAND ${CMAKE_COMMAND} -E copy_if_different ${BLUPI_SOUNDFONT_FILE} ${CMAKE_BINARY_DIR}/soundfont.sf2)
elseif(NOT EXISTS ${BLUPI_SOUNDFONT_FILE})
    message(WARNING "SoundFont submodule missing (git submodule update --init port/third_party/generaluser-gs); "
                    "the programs will have no music")
endif()

# The browser package (cna_port/web/README.txt): build/cna-web/package, served by its serve.py.
if(EMSCRIPTEN)
    add_custom_target(cna_web_package
        COMMAND ${CMAKE_COMMAND} -DBUILD=${CMAKE_BINARY_DIR} -DWEB=${BLUPI_CNA_DIR}/web -DPORT=${BLUPI_PORT} -DCNA=${BLUPI_CNA_ROOT}
            -DSOUNDFONT=${BLUPI_SOUNDFONT_FILE}
            -DVERSION=${BLUPI_CNA_VERSION} -DOUT=${CMAKE_BINARY_DIR}/package -P ${BLUPI_CNA_DIR}/cmake/web_package.cmake
        DEPENDS blupi-cna blupi2-cna eggbert-demo-cna eggbert-value-cna blupi-demo-cna
        COMMENT "Packing the web build")
endif()
