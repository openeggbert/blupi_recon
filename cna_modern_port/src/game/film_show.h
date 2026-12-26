// A film of the installed game while it is shown.
#pragma once

#include "files/film.h"
#include "core/units.h"
#include "game/storage.h"

namespace blupi {

class FilmShow {
public:
	// Nothing if the game has no such film or nobody here can read it.
	static std::optional<FilmShow> open(Storage& storage, const std::string& name);

	void advance(double seconds) { seconds_ += seconds; }
	bool over() const { return seconds_ >= film_.frames() / film_.frames_per_second(); }
	const Bitmap& picture() { return film_.show(std::min(static_cast<int>(seconds_ * film_.frames_per_second()), film_.frames() - 1)); }
	int number() const { return film_.shown(); }    // Of the picture shown last.

	const std::optional<Wave>& own_sound() const { return film_.sound(); }
	const std::optional<Wave>& sound_beside() const { return beside_; }     // In a file of its own: so the original had it.

private:
	explicit FilmShow(Film film) : film_(std::move(film)) {}

	Film film_;
	std::optional<Wave> beside_;
	double seconds_ = 0;
};

// Where a film lies in the picture of the game.
constexpr Rect kFilmPlace{ 1, 1, kViewWidth - 1, kViewHeight - 1 };

} // namespace blupi
