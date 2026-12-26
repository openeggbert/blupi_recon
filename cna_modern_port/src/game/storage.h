// Where the game keeps its files. The names are those of the original.
#pragma once

#include "core/binary.h"

#include <format>
#include <optional>
#include <string>
#include <vector>

namespace blupi {

enum class Folder {
	Game,           // The missions and demos of the installed original; never written.
	User,           // Players, saved games, their own missions.
	Exchange,       // Missions to give to others.
	Pictures256,    // Of the installed original: pictures with 256 colours,
	PicturesTrue,   // the same in true colour, as far as there are any,
	Sounds,         // sounds and music,
	Films,          // and films.
};

class Storage {
public:
	virtual ~Storage() = default;
	virtual std::optional<Bytes> read(Folder folder, const std::string& name) = 0;
	virtual bool write(Folder folder, const std::string& name, const Bytes& bytes) = 0;
	virtual void remove(Folder folder, const std::string& name) = 0;
	virtual std::vector<std::string> list(Folder folder, const std::string& ending) = 0;    // Sorted.
};

namespace file_name {
inline std::string mission(int number) { return std::format("world{:03}.blp", number); }
inline std::string own_mission(int player, int number) { return std::format("u{:03}-{:03}.blp", player, number); }
inline std::string saved_game(int player, int slot) { return std::format("s{:03}-{:03}.blp", player, slot); }
inline std::string player(int number) { return std::format("info{:03}.blp", number); }
inline std::string demo(int number) { return std::format("demo{:03}.blp", number); }
inline std::string picture(const std::string& name) { return name + ".blp"; }
inline std::string sound(int number) { return std::format("sound{:03}.blp", number); }
inline std::string music(int track) { return std::format("music{:03}.blp", track - 1); }
inline std::string film(const std::string& name) { return name + ".avi"; }
inline std::string film_sound(const std::string& name) { return name + ".blp"; }
}

} // namespace blupi
