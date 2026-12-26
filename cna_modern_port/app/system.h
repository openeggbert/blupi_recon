// What differs between the systems the game runs on.
#pragma once

#include <filesystem>
#include <string>

namespace blupi::app {

// Where players, saved games and own missions are kept.
std::filesystem::path user_folder();

// Words to who started the program: in the terminal, or in a window of their
// own where there is none.
void tell(const std::string& words);

} // namespace blupi::app
