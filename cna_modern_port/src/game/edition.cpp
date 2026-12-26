#include "game/edition.h"

#include <algorithm>

namespace blupi {

const std::vector<std::string>& Edition::names()
{
	static const std::vector<std::string> all{
		"eggbert", "blupi-en", "blupi-de", "blupi-fr",
		"blupi1-us", "blupi1-de", "blupi1-fr", "blupi1-demo",
		"eggbert1-en", "eggbert1-de", "eggbert1-es", "eggbert1-fr", "eggbert1-it", "eggbert1-pt", "eggbert1-demo", "eggbert1-value",
	};
	return all;
}

std::optional<Edition> Edition::named(const std::string& name)
{
	if (std::ranges::find(names(), name) == names().end()) return std::nullopt;
	if (name == "eggbert") return Edition{ .credit = "by www.epsitec.com", .intro_screens = true };

	const std::string kind = name.substr(name.find('-') + 1);           // The language, or what is cut out.
	if (name.starts_with("blupi-")) return Edition{ .title = "Speedy Blupi 2", .family = "blupi", .texts = "blupi-" + kind, .version = "Version 2.2", .goodbye_screen = true };

	const bool is_blupi = name.starts_with("blupi1-");
	Edition e;
	e.first_game = true;
	e.goodbye_screen = is_blupi;
	e.title = is_blupi ? "Speedy Blupi" : "Speedy Eggbert";
	e.family = is_blupi ? "blupi" : "eggbert";
	e.version = is_blupi ? "Version 1.0" : "Version 1.1";
	e.texts = e.family + "-" + kind;
	if (kind == "value") {
		e.release = Release::Valueware;
		e.title = "Speedy Eggbert Valueware";
		e.badge = "VALUEWARE";
		e.version = "Version 1.0";
		e.texts = "eggbert-en";
	} else if (kind == "demo") {
		e.release = is_blupi ? Release::June1998 : Release::Demo;
		e.title += " Demo";
		e.badge = "D E M O";
		e.version = is_blupi ? "Version 0.8" : "Version 1.0";
		if (!is_blupi) e.texts = "eggbert-en";
	}
	return e;
}

} // namespace blupi
