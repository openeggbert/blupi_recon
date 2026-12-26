cmake_minimum_required(VERSION 3.28)
project(blupi_modern VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_CXX_SCAN_FOR_MODULES OFF)
if(NOT CMAKE_BUILD_TYPE)
	set(CMAKE_BUILD_TYPE RelWithDebInfo)
endif()

option(BLUPI_TESTS "Build the comparison with the historical game code" ON)
option(BLUPI_APP "Build the game itself (needs CNA)" OFF)
set(NLOHMANN_JSON_ROOT "$ENV{HOME}/deps/nlohmann_json-v3.11.3" CACHE PATH "nlohmann/json source tree")
# The rest of the repository is only read, never changed: the historical source
# and the network code of the SDL3 port for the tests, TinySoundFont, a SoundFont.
get_filename_component(BLUPI_REPO "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)

# --- The rules of the game: no graphics, no audio, no files but its own data.
file(GLOB_RECURSE data_files CONFIGURE_DEPENDS data/*.json)
set(embedded ${CMAKE_CURRENT_BINARY_DIR}/embedded_data.cpp)
add_custom_command(OUTPUT ${embedded}
	COMMAND ${CMAKE_COMMAND} -DDIR=${CMAKE_CURRENT_SOURCE_DIR}/data -DOUT=${embedded} -P ${CMAKE_CURRENT_SOURCE_DIR}/cmake/embed_data.cmake
	DEPENDS ${data_files} cmake/embed_data.cmake)

file(GLOB_RECURSE core_sources CONFIGURE_DEPENDS src/data/*.cpp src/entity/*.cpp src/player/*.cpp src/sim/*.cpp src/world/*.cpp src/files/*.cpp src/net/*.cpp src/editor/*.cpp src/render/*.cpp src/game/*.cpp src/audio/*.cpp)
add_library(blupi_core STATIC ${core_sources} ${embedded})
target_include_directories(blupi_core PUBLIC src)
set_target_properties(blupi_core PROPERTIES POSITION_INDEPENDENT_CODE ON)      # The program with CNA wants it so.
target_include_directories(blupi_core SYSTEM PRIVATE ${NLOHMANN_JSON_ROOT}/include ${NLOHMANN_JSON_ROOT}/single_include)
target_include_directories(blupi_core SYSTEM PRIVATE ${BLUPI_REPO}/port/third_party)      # tinysoundfont/
target_compile_options(blupi_core PRIVATE -Wall -Wextra -Wpedantic -Wconversion -Wshadow)
set_source_files_properties(src/audio/tinysoundfont.cpp PROPERTIES COMPILE_OPTIONS -w)       # Not ours to tidy.

# Playing together with others, also with the SDL and CNA ports of the original:
# by UDP (ENet) and through a Free Direct server (a WebSocket, with Mbed TLS for
# wss://). Neither ENet nor Mbed TLS is contained here.
set(BLUPI_ENET_ROOT "$ENV{HOME}/deps/enet" CACHE PATH "The ENet source tree; without it there are no games of several players")
set(BLUPI_MBEDTLS_ROOT "$ENV{HOME}/deps/mbedtls-3.6.7" CACHE PATH "The source tree of an Mbed TLS 3.6 release; without it there is no wss://")
if(EXISTS ${BLUPI_ENET_ROOT}/include/enet/enet.h)
	set(enet_sources callbacks.c compress.c host.c list.c packet.c peer.c protocol.c $<IF:$<BOOL:${WIN32}>,win32.c,unix.c>)
	list(TRANSFORM enet_sources PREPEND ${BLUPI_ENET_ROOT}/)
	add_library(enet_of_blupi STATIC ${enet_sources})
	target_include_directories(enet_of_blupi SYSTEM PUBLIC ${BLUPI_ENET_ROOT}/include)
	target_compile_options(enet_of_blupi PRIVATE -w)
	if(WIN32)
		target_link_libraries(enet_of_blupi PUBLIC ws2_32 winmm)
	else()
		target_compile_definitions(enet_of_blupi PRIVATE HAS_SOCKLEN_T=1 HAS_FCNTL=1 HAS_POLL=1 HAS_GETADDRINFO=1 HAS_GETNAMEINFO=1 HAS_INET_PTON=1 HAS_INET_NTOP=1 HAS_MSGHDR_FLAGS=1)
	endif()
	file(GLOB net_sources CONFIGURE_DEPENDS src/net_enet/*.cpp)
	add_library(blupi_net STATIC ${net_sources})
	target_compile_definitions(blupi_net PUBLIC BLUPI_HAS_NET)
	target_link_libraries(blupi_net PUBLIC blupi_core PRIVATE enet_of_blupi)
	target_compile_options(blupi_net PRIVATE -Wall -Wextra -Wpedantic -Wconversion -Wshadow)
	set_target_properties(enet_of_blupi blupi_net PROPERTIES POSITION_INDEPENDENT_CODE ON)
	if(EXISTS ${BLUPI_MBEDTLS_ROOT}/library/ssl_tls.c)
		file(GLOB mbedtls_sources ${BLUPI_MBEDTLS_ROOT}/library/*.c)
		add_library(mbedtls_of_blupi STATIC ${mbedtls_sources})
		target_include_directories(mbedtls_of_blupi SYSTEM PUBLIC ${BLUPI_MBEDTLS_ROOT}/include PRIVATE ${BLUPI_MBEDTLS_ROOT}/library)
		target_compile_options(mbedtls_of_blupi PRIVATE -w)
		set_target_properties(mbedtls_of_blupi PROPERTIES POSITION_INDEPENDENT_CODE ON)
		target_link_libraries(blupi_net PRIVATE mbedtls_of_blupi)
		target_compile_definitions(blupi_net PRIVATE BLUPI_HAS_TLS)
		if(WIN32)
			target_link_libraries(mbedtls_of_blupi PUBLIC bcrypt ws2_32)
			target_link_libraries(blupi_net PRIVATE crypt32)
		endif()
	else()
		message(STATUS "No Mbed TLS in ${BLUPI_MBEDTLS_ROOT}: servers with wss:// cannot be reached")
	endif()
else()
	message(STATUS "No ENet in ${BLUPI_ENET_ROOT}: games of several players are left out")
endif()

# Pictures of the game without a window.
add_executable(blupi_shots tools/shots.cpp)
target_link_libraries(blupi_shots PRIVATE blupi_core)
if(WIN32)
	enable_language(RC)
	target_sources(blupi_shots PRIVATE app/blupi.rc)        # File names in UTF-8.
endif()

if(BLUPI_TESTS)
	enable_testing()
	add_subdirectory(tests)
endif()
if(BLUPI_APP)
	add_subdirectory(app)
endif()
