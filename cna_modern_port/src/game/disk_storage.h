// The files of the game on a disk: the installed original in one place, what
// the players make in another.
#pragma once

#include "game/storage.h"

#include <filesystem>

namespace blupi {

class DiskStorage final : public Storage {
public:
	// `game`: where DATA, IMAGE08, IMAGE16 and SOUND of the original lie.
	DiskStorage(std::filesystem::path game, std::filesystem::path user);

	std::optional<Bytes> read(Folder folder, const std::string& name) override;
	bool write(Folder folder, const std::string& name, const Bytes& bytes) override;
	void remove(Folder folder, const std::string& name) override;
	std::vector<std::string> list(Folder folder, const std::string& ending) override;

	bool has_game() const;                  // The first mission is there.

private:
	std::filesystem::path folder_of(Folder folder) const;
	// The original did not mind capitals in file names; disks nowadays may.
	std::optional<std::filesystem::path> find(Folder folder, const std::string& name) const;

	std::filesystem::path game_, user_;
};

} // namespace blupi
