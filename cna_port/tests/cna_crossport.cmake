# The CNA and the SDL3 program show the same screens (tests/CMakeLists.txt, cna_crossport): the title (frame
# 100) and the attract-mode demo in play (frame 1200), at 16 and 8 bits, written by each program's
# --screenshot and compared byte for byte. Both run headless: this is the game code and the software
# renderer compiled in the CNA build, not CNA's presentation (that is cna_window). Inputs: CNA, SDL3, DATA, WORK.
file(REMOVE_RECURSE ${WORK})
foreach(depth 16 8)
    foreach(port cna sdl3)
        if(port STREQUAL "cna")
            set(exe ${CNA})
        else()
            set(exe ${SDL3})
        endif()
        file(MAKE_DIRECTORY ${WORK}/${port}${depth}/user)
        execute_process(COMMAND ${exe} --headless --data ${DATA} --user ${WORK}/${port}${depth}/user --color ${depth}
                                --frames 1200 --screenshot 100:${WORK}/${port}${depth}/title.bmp
                                --screenshot 1200:${WORK}/${port}${depth}/play.bmp
                        RESULT_VARIABLE result OUTPUT_QUIET ERROR_VARIABLE err TIMEOUT 300)
        if(NOT result EQUAL 0)
            message(FATAL_ERROR "${port} exit ${result}: ${err}")
        endif()
    endforeach()
    foreach(shot title play)
        execute_process(COMMAND ${CMAKE_COMMAND} -E compare_files ${WORK}/cna${depth}/${shot}.bmp ${WORK}/sdl3${depth}/${shot}.bmp
                        RESULT_VARIABLE same)
        if(NOT same EQUAL 0)
            message(FATAL_ERROR "${shot} at ${depth} bits differs from the SDL3 port's (${WORK})")
        endif()
    endforeach()
endforeach()
message(STATUS "title and attract play identical to the SDL3 port's at 16 and 8 bits")
