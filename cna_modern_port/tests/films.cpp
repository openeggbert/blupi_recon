// Compares the films as this program sees them with the same films as ffmpeg
// does: films <film.avi> <raw rgb24 pictures by ffmpeg> [allowed difference]
// Or damages one in every way and looks whether it can be read without harm
// (best with -fsanitize=address): films <film.avi> damaged <how many times>
#include "files/film.h"

#include <cstdlib>
#include <fstream>
#include <iostream>
#include <iterator>
#include <random>
#include <string>

int main(int argc, char** argv)
{
	using namespace blupi;
	if (argc < 3) return std::cerr << "films <film> <pictures> [allowed difference]\n", 2;
	const auto read = [](const char* name) {
		std::ifstream in(name, std::ios::binary);
		return Bytes(std::istreambuf_iterator<char>(in), {});
	};
	if (std::string(argv[2]) == "damaged") {
		const Bytes whole = read(argv[1]);
		const int times = argc > 3 ? std::atoi(argv[3]) : 100;
		int films = 0;
		for (int i = 0; i < times; ++i) {
			std::mt19937 random(static_cast<unsigned>(i));
			Bytes bytes = whole;
			// Half of them in the head, where the sizes are.
			for (unsigned n = 1 + random() % 20; n > 0; --n) bytes[random() % (random() % 2 ? bytes.size() : std::min<std::size_t>(bytes.size(), 400))] = static_cast<std::uint8_t>(random());
			if (random() % 4 == 0) bytes.resize(random() % bytes.size());
			auto film = Film::open(std::move(bytes));
			if (!film) continue;
			++films;
			film->show(std::min(film->frames() - 1, 50));
		}
		std::cout << argv[1] << ": damaged " << times << " times, still a film " << films << " times\n";
		return 0;
	}
	auto film = Film::open(read(argv[1]));
	if (!film) return std::cerr << argv[1] << ": not a film\n", 1;
	const Bytes wanted = read(argv[2]);
	const int allowed = argc > 3 ? std::atoi(argv[3]) : 0;

	const std::size_t pixels = static_cast<std::size_t>(film->width()) * static_cast<std::size_t>(film->height());
	if (wanted.size() != pixels * 3 * static_cast<std::size_t>(film->frames())) return std::cerr << argv[1] << ": " << film->frames() << " pictures, " << wanted.size() / (pixels * 3) << " wanted\n", 1;
	int worst = 0, first_wrong = -1;
	std::size_t wrong = 0;
	for (int i = 0; i < film->frames(); ++i) {
		const Bitmap& picture = film->show(i);
		const std::uint8_t* w = wanted.data() + static_cast<std::size_t>(i) * pixels * 3;
		for (std::size_t p = 0; p < pixels; ++p) {
			for (std::size_t c = 0; c < 3; ++c) {
				const int difference = std::abs(picture.rgba[4 * p + c] - w[3 * p + c]);
				worst = std::max(worst, difference);
				if (difference <= allowed) continue;
				if (first_wrong < 0) first_wrong = i;
				++wrong;
			}
		}
	}
	std::cout << argv[1] << ": " << film->width() << 'x' << film->height() << ", " << film->frames() << " pictures, " << film->frames_per_second() << " a second, sound " << (film->sound() ? film->sound()->rate : 0) << ", largest difference " << worst << ", " << wrong << " wrong values";
	if (first_wrong >= 0) std::cout << " from picture " << first_wrong << " on";
	std::cout << '\n';
	return wrong == 0 ? 0 : 1;
}
