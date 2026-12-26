// The files of data/<game>/, compiled into the program (cmake/embed_data.cmake).
#pragma once

#include <string_view>

namespace blupi {

std::string_view embedded_file(std::string_view name);        // Empty if there is none.

} // namespace blupi
