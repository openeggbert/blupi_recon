#include "game/disk_storage.h"

#include <algorithm>
#include <fstream>

namespace blupi {
namespace {

namespace fs = std::filesystem;

std::string lower(std::string s)
{
	std::ranges::transform(s, s.begin(), [](unsigned char c) { return static_cast<char>(c >= 'A' && c <= 'Z' ? c - 'A' + 'a' : c); });
	return s;
}

// The entry of `folder` with this name, whatever its capitals.
// In UTF-8 on every system. Windows has names that its older sets of letters do not.
std::string last_name(const fs::path& p)
{
	const std::u8string name = p.filename().u8string();
	return { name.begin(), name.end() };
}

std::optional<fs::path> entry(const fs::path& folder, const std::string& name)
{
	std::error_code error;
	if (fs::exists(folder / name, error)) return folder / name;
	const std::string wanted = lower(name);
	for (const auto& e : fs::directory_iterator(folder, error))
		if (lower(last_name(e.path())) == wanted) return e.path();
	return std::nullopt;
}

bool writable(Folder f) { return f == Folder::User || f == Folder::Exchange; }

// Names come from players too: nothing may leave its folder.
bool plain(const std::string& name) { return !name.empty() && name.find_first_of("/\\:") == std::string::npos && name != "." && name != ".."; }

} // namespace

DiskStorage::DiskStorage(fs::path game, fs::path user) : game_(std::move(game)), user_(std::move(user)) {}

fs::path DiskStorage::folder_of(Folder folder) const
{
	const auto installed = [&](const char* name) { return entry(game_, name).value_or(game_ / name); };
	switch (folder) {
	case Folder::Game: return installed("data");
	case Folder::Pictures256: return entry(game_, "image08") ? installed("image08") : installed("image");     // The first demo had one folder only.
	case Folder::PicturesTrue: return installed("image16");
	case Folder::Sounds: return installed("sound");
	case Folder::Films: return installed("movie");
	case Folder::User: return user_ / "data";
	case Folder::Exchange: return user_ / "exchange";
	}
	return user_;
}

std::optional<fs::path> DiskStorage::find(Folder folder, const std::string& name) const
{
	return plain(name) ? entry(folder_of(folder), name) : std::nullopt;
}

std::optional<Bytes> DiskStorage::read(Folder folder, const std::string& name)
{
	const auto path = find(folder, name);
	if (!path) return std::nullopt;
	std::ifstream in(*path, std::ios::binary);
	if (!in) return std::nullopt;
	return Bytes(std::istreambuf_iterator<char>(in), {});
}

bool DiskStorage::write(Folder folder, const std::string& name, const Bytes& bytes)
{
	if (!writable(folder) || !plain(name)) return false;
	std::error_code error;
	fs::create_directories(folder_of(folder), error);
	const fs::path path = find(folder, name).value_or(folder_of(folder) / name);
	// First beside it, so that a full disk leaves the old file whole.
	fs::path fresh = path;
	fresh += ".new";
	{
		std::ofstream out(fresh, std::ios::binary | std::ios::trunc);
		out.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
		if (!out) return false;
	}
	fs::rename(fresh, path, error);
	return !error;
}

void DiskStorage::remove(Folder folder, const std::string& name)
{
	if (!writable(folder)) return;
	std::error_code error;
	if (const auto path = find(folder, name)) fs::remove(*path, error);
}

std::vector<std::string> DiskStorage::list(Folder folder, const std::string& ending)
{
	std::vector<std::string> names;
	std::error_code error;
	for (const auto& e : fs::directory_iterator(folder_of(folder), error)) {
		const std::string name = last_name(e.path());
		if (lower(name).ends_with(ending)) names.push_back(name);
	}
	std::ranges::sort(names);
	return names;
}

bool DiskStorage::has_game() const { return find(Folder::Game, file_name::mission(1)).has_value(); }

} // namespace blupi
