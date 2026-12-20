# CNA as a read-only subproject (cna_port/README.md, "CNA").
#
# The checkout is never written: its configure would otherwise keep its SDL3 build cache beside its own
# sources (.sdl-prebuilt-*), so the cache goes into this build tree. Everything CNA builds lands in
# <build>/cna. Only the public API is used by the port (Microsoft::Xna::Framework, the CNAEXT members and
# CNA/Platform/*; never CNA/Internal/*).

set(BLUPI_CNA_ROOT "${BLUPI_REPO}/../../libcna/cna" CACHE PATH "The CNA checkout (read-only)")
get_filename_component(BLUPI_CNA_ROOT "${BLUPI_CNA_ROOT}" ABSOLUTE)
if(NOT EXISTS "${BLUPI_CNA_ROOT}/CMakeLists.txt")
    message(FATAL_ERROR "No CNA checkout at ${BLUPI_CNA_ROOT}; set BLUPI_CNA_ROOT")
endif()
execute_process(COMMAND git -C "${BLUPI_CNA_ROOT}" rev-parse HEAD OUTPUT_VARIABLE BLUPI_CNA_COMMIT
                OUTPUT_STRIP_TRAILING_WHITESPACE ERROR_QUIET)
message(STATUS "CNA port: CNA at ${BLUPI_CNA_ROOT} (${BLUPI_CNA_COMMIT})")

# Only what the games use: no tests, examples, networking/Guide (the port has its own multiplayer),
# video, glTF compression, wave-bank codecs or font pipeline. Defaults; a cache value given on the
# command line wins.
set(CNA_BUILD_TESTS OFF CACHE BOOL "Build CNA tests")
set(CNA_BUILD_EXAMPLES OFF CACHE BOOL "Build CNA example applications")
set(CNA_BUILD_C_API OFF CACHE BOOL "Build the CNA C API")
set(CNA_ENABLE_NET OFF CACHE BOOL "CNA networking")
set(CNA_ENABLE_GAMER_SERVICES OFF CACHE BOOL "CNA GamerServices")
set(CNA_ENABLE_VIDEO OFF CACHE STRING "CNA video")
set(CNA_ENABLE_DRACO OFF CACHE BOOL "CNA Draco")
set(CNA_ENABLE_WAVEBANK_CODECS OFF CACHE STRING "CNA wave-bank codecs")
set(CNA_ENABLE_FONT_PIPELINE OFF CACHE STRING "CNA font pipeline")
set(CNA_SHARED_LIBRARY OFF CACHE BOOL "CNA as one shared library")
if(APPLE)
    # The programs as application bundles (cna_apple_configure_bundle, cmake/programs.cmake).
    set(CNA_APPLE_BUNDLE_MACOS_EXECUTABLES ON CACHE BOOL "macOS application bundles")
    set(CNA_APPLE_BUNDLE_IDENTIFIER_PREFIX "com.openeggbert.speedyblupi" CACHE STRING "Bundle identifier prefix")
endif()
set(CNA_SDL_PREBUILT_ROOT "${CMAKE_BINARY_DIR}/cna-sdl" CACHE PATH "CNA's SDL3 build cache (inside this build tree)")

# Every renderer CNA offers on the platform, chosen at run time (--renderer, CNA_GRAPHICS_RENDERER).
if(EMSCRIPTEN)
    set(_blupi_renderers "WEBGL2;WEBGPU")
    set(_blupi_default WEBGL2)
elseif(ANDROID)
    set(_blupi_renderers "OPENGLES3;SDLGPU")
    set(_blupi_default OPENGLES3)
elseif(IOS OR CMAKE_SYSTEM_NAME STREQUAL "iOS")
    set(_blupi_renderers "SDLGPU;SOFTWARE")
    set(_blupi_default SDLGPU)
elseif(APPLE)
    set(_blupi_renderers "SDLGPU;OPENGL33;WEBGPU;FNA3D;SOFTWARE;HEADLESS;STUB")
    set(_blupi_default SDLGPU)
elseif(WIN32)
    set(_blupi_renderers "SDLGPU;DIRECTX9;OPENGL33;OPENGLES3;FNA3D;SOFTWARE;HEADLESS;STUB")
    set(_blupi_default SDLGPU)
else()
    set(_blupi_renderers "OPENGLES3;OPENGL33;SDLGPU;WEBGPU;FNA3D;SOFTWARE;HEADLESS;STUB")
    set(_blupi_default OPENGLES3)
endif()
set(CNA_GRAPHICS_RENDERERS "${_blupi_renderers}" CACHE STRING "Renderers compiled into the programs")
set(CNA_GRAPHICS_RENDERER "${_blupi_default}" CACHE STRING "The default renderer")

# Shared third-party checkouts (~/deps, the machine's build rules): FNA3D at CNA's pin, wgpu-native.
if(NOT DEFINED FETCHCONTENT_SOURCE_DIR_FNA3D AND EXISTS "$ENV{HOME}/deps/libcna-FNA3D/CMakeLists.txt")
    set(FETCHCONTENT_SOURCE_DIR_FNA3D "$ENV{HOME}/deps/libcna-FNA3D" CACHE PATH "FNA3D checkout")
endif()
if(NOT EMSCRIPTEN AND NOT ANDROID AND NOT APPLE AND NOT WIN32
   AND NOT CNA_WEBGPU_ROOT AND EXISTS "$ENV{HOME}/deps/wgpu-native-v29.0.1.1/include")
    set(CNA_WEBGPU_ROOT "$ENV{HOME}/deps/wgpu-native-v29.0.1.1" CACHE PATH "wgpu-native release")
endif()
set(FETCHCONTENT_UPDATES_DISCONNECTED ON CACHE BOOL "Do not re-fetch on every configure")

add_subdirectory("${BLUPI_CNA_ROOT}" cna EXCLUDE_FROM_ALL)

# The libraries the port links: the runtime (game, graphics, input, audio), and in a browser CNA's
# Asyncify link contract (the game's own loop yields to the browser).
add_library(blupi_cna_runtime INTERFACE)
target_link_libraries(blupi_cna_runtime INTERFACE CNA::Runtime)
if(EMSCRIPTEN)
    target_link_libraries(blupi_cna_runtime INTERFACE CNA::EmscriptenAsyncify)
endif()
