cmake_minimum_required(VERSION 3.25)

# Speedy Blupi / Speedy Eggbert 1 and 2 on CNA (cna_port/README.md).
#
# Additive to the repository: the historical sources (../src, ../games/*) and the SDL3 port's
# backend-neutral code (../port/common, ../port/games) are compiled from where they are, unchanged.
# Only the SDL3 host layer (port/common/platform's SDL files) is replaced, by cna_port/platform on
# CNA's public API. Nothing here changes what ../port, ../freeapi or the matching tools build.
#
# Ownership:
#   ../src, ../games/*          historical reconstruction (read-only)
#   ../port/common, ../port/games   SDL3 port code compiled unchanged (read-only from here)
#   platform/                   the CNA host: window, presentation, input, audio, music, touch
#   app/, ui/                   the CNA programs' identity; the Display options screen derivative
file(STRINGS ${CMAKE_CURRENT_SOURCE_DIR}/VERSION.txt BLUPI_CNA_VERSION LIMIT_COUNT 1)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${CMAKE_CURRENT_SOURCE_DIR}/VERSION.txt)
string(REGEX MATCH "^[0-9]+\\.[0-9]+\\.[0-9]+" BLUPI_CNA_VERSION_NUMBER "${BLUPI_CNA_VERSION}")
project(blupi_cna_port VERSION ${BLUPI_CNA_VERSION_NUMBER} LANGUAGES C CXX)

set(BLUPI_REPO ${CMAKE_CURRENT_SOURCE_DIR}/..)
get_filename_component(BLUPI_REPO "${BLUPI_REPO}" ABSOLUTE)
set(BLUPI_PORT ${BLUPI_REPO}/port)
set(BLUPI_COMMON ${BLUPI_PORT}/common)
set(BLUPI_HIST_SRC ${BLUPI_REPO}/src)
set(BLUPI_CNA_DIR ${CMAKE_CURRENT_SOURCE_DIR})

include(cmake/cna.cmake)

# The game code keeps the SDL3 port's language level; CNA's own targets are C++23 and only the CNA
# host (platform/) sees CNA headers.
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(EMSCRIPTEN)
    # CNA's exception ABI must be the same in every object of a browser program.
    add_compile_options(-fexceptions)
endif()

include(cmake/programs.cmake)

if(NOT ANDROID AND NOT EMSCRIPTEN AND NOT CMAKE_CROSSCOMPILING)
    enable_testing()
    add_subdirectory(tests)
endif()
