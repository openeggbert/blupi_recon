# The game itself: the core with a window, pictures, sound and controls of CNA.
#
# CNA is not compiled here. It is taken from a finished build, as other
# projects on CNA do it, so that the engine is compiled once for all of them:
#   BLUPI_CNA_ROOT    the checkout of CNA, for its headers (never written)
#   BLUPI_CNA_BUILD   a finished build of CNA with libcna.so: the folder that
#                     holds CNA/ and cna-sdl-prebuilt/
# With BLUPI_BUILD_CNA=ON it is compiled here instead, where there is no such
# build, and always for Windows. It takes long and should not be done where
# others build CNA too.
set(BLUPI_CNA_ROOT "${BLUPI_REPO}/../../libcna/cna" CACHE PATH "The CNA checkout (only read)")
set(BLUPI_CNA_BUILD "${BLUPI_CNA_ROOT}/../cna-ui/build" CACHE PATH "A finished build that contains CNA")
option(BLUPI_BUILD_CNA "Compile CNA together with the game" OFF)
get_filename_component(BLUPI_CNA_ROOT "${BLUPI_CNA_ROOT}" ABSOLUTE)
get_filename_component(BLUPI_CNA_BUILD "${BLUPI_CNA_BUILD}" ABSOLUTE)
if(NOT EXISTS "${BLUPI_CNA_ROOT}/CMakeLists.txt")
	message(FATAL_ERROR "No CNA checkout at ${BLUPI_CNA_ROOT}; set BLUPI_CNA_ROOT")
endif()

add_library(blupi_cna INTERFACE)
if(BLUPI_BUILD_CNA)
	set(CNA_BUILD_TESTS OFF CACHE BOOL "Build CNA tests")
	set(CNA_BUILD_EXAMPLES OFF CACHE BOOL "Build CNA example applications")
	set(CNA_ENABLE_NET OFF CACHE BOOL "Build CNA networking")
	set(CNA_ENABLE_GAMER_SERVICES OFF CACHE BOOL "Build CNA GamerServices")
	set(CNA_ENABLE_VIDEO OFF CACHE STRING "FFmpeg video playback")
	set(CNA_ENABLE_DRACO OFF CACHE BOOL "Compressed models")
	set(CNA_BUILD_C_API OFF CACHE BOOL "The C interface of CNA")
	set(CNA_ENABLE_WAVEBANK_CODECS OFF CACHE STRING "FFmpeg WaveBank codecs")
	set(CNA_ENABLE_FONT_PIPELINE OFF CACHE STRING "SpriteFont source pipeline")
	if(WIN32)       # Has no OpenGL ES of its own.
		set(CNA_GRAPHICS_RENDERER OPENGL33 CACHE STRING "Default CNA renderer")
		set(CNA_GRAPHICS_RENDERERS "OPENGL33;SOFTWARE" CACHE STRING "Linked CNA renderers")
	else()
		set(CNA_GRAPHICS_RENDERER OPENGLES3 CACHE STRING "Default CNA renderer")
		set(CNA_GRAPHICS_RENDERERS "OPENGLES3;SOFTWARE" CACHE STRING "Linked CNA renderers")
	endif()
	set(CNA_SDL_PREBUILT_ROOT "${CMAKE_BINARY_DIR}/cna-sdl-prebuilt" CACHE PATH "CNA's SDL build cache")
	set(FETCHCONTENT_UPDATES_DISCONNECTED ON CACHE BOOL "Do not fetch again on every configure")
	add_subdirectory("${BLUPI_CNA_ROOT}" cna EXCLUDE_FROM_ALL SYSTEM)
	target_link_libraries(blupi_cna INTERFACE CNA::Runtime)
elseif(WIN32)
	message(FATAL_ERROR "For Windows CNA is compiled with the game: pass -DBLUPI_BUILD_CNA=ON")
else()
	set(cna "${BLUPI_CNA_BUILD}/CNA/libcna.so")
	if(NOT EXISTS "${cna}")
		message(FATAL_ERROR "No finished CNA in '${BLUPI_CNA_BUILD}' (CNA/libcna.so). Build a project that contains it, "
			"pass -DBLUPI_CNA_BUILD=<its build>, or compile CNA here with -DBLUPI_BUILD_CNA=ON.")
	endif()
	# The same checkouts and switches that this CNA was built with.
	load_cache("${BLUPI_CNA_BUILD}" READ_WITH_PREFIX FROM_ CNA_SHARP_RUNTIME_ROOT CNA_EASYGL_ROOT CNA_GRAPHICS_RENDERERS)
	get_filename_component(sharp "${FROM_CNA_SHARP_RUNTIME_ROOT}" ABSOLUTE)
	get_filename_component(easygl "${FROM_CNA_EASYGL_ROOT}" ABSOLUTE)
	foreach(module core runtime math graphics graphics-ext input audio media content storage devices devices-ext diagnostics platform
			renderers/easygl renderers/software)
		target_include_directories(blupi_cna SYSTEM INTERFACE "${BLUPI_CNA_ROOT}/modules/${module}/include")
	endforeach()
	foreach(module core runtime io text xml xml-serialization uri collections collections-object-model component-model buffers globalization
			resources threading time-zone storage security-cryptography)
		target_include_directories(blupi_cna SYSTEM INTERFACE "${sharp}/modules/${module}/include")
	endforeach()
	target_include_directories(blupi_cna SYSTEM INTERFACE "${sharp}/vendor" "${BLUPI_CNA_BUILD}/CNA/SHARP_RUNTIME/generated/include"
		"${BLUPI_CNA_BUILD}/CNA/generated/include" "${easygl}/include" "${BLUPI_CNA_BUILD}/CNA/easy-gl/include"
		"${easygl}/../meta-gl/include" "${BLUPI_CNA_BUILD}/CNA/easy-gl/meta-gl/include" "${easygl}/../meta-gl/third_party/Khronos"
		"${BLUPI_CNA_BUILD}/cna-sdl-prebuilt/install/include")
	target_compile_definitions(blupi_cna INTERFACE CNA_DIAGNOSTICS_LEVEL=0 CNA_DRACO_AVAILABLE CNA_GL_PROFILE_OPENGLES3 CNA_PLATFORM_SDL3
		CNA_RENDERER_EASYGL SHARP_RUNTIME_HAS_NATIVE_INT128=1 SOUND_ENABLED XNA5)
	file(GLOB sharp_libraries "${BLUPI_CNA_BUILD}/CNA/SHARP_RUNTIME/libsharp_runtime_*.a")
	# As projects on this CNA link their programs: what is in libcna.so stays
	# there instead of being copied into the program, and it is loaded first.
	target_compile_options(blupi_cna INTERFACE -fPIC)
	target_link_options(blupi_cna INTERFACE "LINKER:--push-state,--as-needed" -lstdc++ "LINKER:--pop-state" "LINKER:-z,nocopyreloc" "LINKER:-z,text")
	target_link_libraries(blupi_cna INTERFACE "-Wl,--push-state,--no-as-needed" "${cna}" "-Wl,--pop-state"
		"-Wl,--start-group" ${sharp_libraries} "-Wl,--end-group" "${cna}")
	message(STATUS "CNA from ${cna} (${FROM_CNA_GRAPHICS_RENDERERS})")
endif()

add_executable(blupi main.cpp app.cpp painter.cpp keyboard.cpp sound_out.cpp system.cpp)
target_link_libraries(blupi PRIVATE blupi_core blupi_cna)
if(TARGET blupi_net)
	target_link_libraries(blupi PRIVATE blupi_net)
endif()
target_compile_options(blupi PRIVATE -Wall -Wextra -Wpedantic -Wshadow)
set_target_properties(blupi PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}")
if(WIN32)
	enable_language(RC)
	target_sources(blupi PRIVATE blupi.rc)
	set_target_properties(blupi PROPERTIES WIN32_EXECUTABLE ON)     # No terminal beside the game.
	if(MINGW)
		target_link_options(blupi PRIVATE -static-libgcc -static-libstdc++)
	endif()
	if(COMMAND cna_deploy_runtime)
		cna_deploy_runtime(blupi)       # The libraries of SDL beside the program.
	endif()
endif()

# Instruments for the music, if that submodule of the repository is there.
set(BLUPI_SOUND_FONT "${BLUPI_REPO}/port/third_party/generaluser-gs/GeneralUser-GS.sf2" CACHE FILEPATH "A SoundFont for the music, used when none is given")
if(EXISTS "${BLUPI_SOUND_FONT}")
	target_compile_definitions(blupi PRIVATE BLUPI_SOUND_FONT="${BLUPI_SOUND_FONT}")
endif()
