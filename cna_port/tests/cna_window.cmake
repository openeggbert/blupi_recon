# Presentation through one CNA renderer in a real window (tests/CMakeLists.txt, cna_window): every presented
# frame read back from the back buffer must equal the frame the port uploaded (--cna-present-check; the
# sizes are 1:1). Renderers without pixels (HEADLESS, STUB) must present the same frames without error.
# Run on a private display (run_gpu_tests_private.sh). Inputs: EXE, DATA, RENDERER, ARGS, WORK.
separate_arguments(args NATIVE_COMMAND "${ARGS}")
file(REMOVE_RECURSE ${WORK})
file(MAKE_DIRECTORY ${WORK}/user)
execute_process(COMMAND ${EXE} --renderer ${RENDERER} --cna-present-check --windowed --data ${DATA}
                        --user ${WORK}/user --frames 100 ${args}
                RESULT_VARIABLE result OUTPUT_VARIABLE out ERROR_VARIABLE out TIMEOUT 300)
file(WRITE ${WORK}/output.txt "${out}")
if(NOT result EQUAL 0)
    message(FATAL_ERROR "exit ${result}:\n${out}")
endif()
string(REGEX MATCH "cna-present-check: [^\n]*" summary "${out}")
if(NOT summary MATCHES "cna-present-check: ${RENDERER}, ([0-9]+) frames compared, 0 differ")
    message(FATAL_ERROR "no clean present check for ${RENDERER}:\n${out}")
endif()
set(compared ${CMAKE_MATCH_1})
if(compared EQUAL 0 AND NOT RENDERER MATCHES "^(HEADLESS|STUB)$")
    message(FATAL_ERROR "${RENDERER} presented no frame that could be read back:\n${out}")
endif()
string(REGEX MATCH "presented [0-9]+ frames in [^\n]*" rate "${out}")
message(STATUS "${summary}; ${rate}")
