#include "game/film_show.h"

namespace blupi {

std::optional<FilmShow> FilmShow::open(Storage& storage, const std::string& name)
{
	auto file = storage.read(Folder::Films, file_name::film(name));
	auto film = file ? Film::open(std::move(*file)) : std::nullopt;
	if (!film) return std::nullopt;
	FilmShow show(std::move(*film));
	if (const auto sound = storage.read(Folder::Films, file_name::film_sound(name))) show.beside_ = load_wave(*sound);
	return show;
}

} // namespace blupi
