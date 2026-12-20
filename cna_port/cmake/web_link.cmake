# The browser programs' link options (cna_port/web/README.md). CNA's own contract comes with
# blupi_cna_runtime (CNA::EmscriptenAsyncify, its exception ABI, WebGL 2 exactly); the page's loader
# (cna_port/web/loader.js) mounts the player's game folder and the saves (IDBFS) and calls main.
include_guard(GLOBAL)
function(blupi_cna_web_link target)
    target_link_options(${target} PRIVATE
        -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=128MB -sSTACK_SIZE=5MB -sASYNCIFY_STACK_SIZE=131072
        -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 -sFORCE_FILESYSTEM=1 -lidbfs.js
        "-sEXPORTED_RUNTIME_METHODS=['FS','IDBFS','callMain','stringToUTF8','UTF8ToString']"
        "-sEXPORTED_FUNCTIONS=['_main','_blupi_host_paste_buffer','_blupi_host_pasted','_blupi_host_paste_failed']"
        -sMODULARIZE=0)
    set_target_properties(${target} PROPERTIES SUFFIX ".js")
endfunction()
