#include "game/texts.h"

#include "core/windows_1252.h"
#include "data/json_reading.h"

namespace blupi {

Texts::Texts(const std::string& game, const std::string& pack)
{
	const Json j = load_file(game, ("texts/" + pack + ".json").c_str());
	language_ = j.at("language");
	code_ = j.at("code");
	if (j.contains("characters"))
		for (const auto& [letter, c] : j["characters"].items()) letters_[std::stoi(letter)] = character_of(c);
	for (const auto& [id, text] : j.at("texts").items()) texts_[std::stoi(id)] = to_windows_1252(text.get<std::string>());
}

Font Texts::with_own_letters(Font font) const
{
	for (const auto& [letter, c] : letters_) font.characters.at(static_cast<std::size_t>(letter)) = c;
	return font;
}

const std::string& Texts::operator[](int id) const
{
	static const std::string none;
	const auto it = texts_.find(id);
	return it == texts_.end() ? none : it->second;
}

// Knows what the texts use: %d, %s and numbers with leading zeros as %.2d.
void Texts::put(std::string& s, std::size_t& at, const std::string& value)
{
	at = s.find('%', at);
	if (at == std::string::npos) return;
	const std::size_t end = s.find_first_of("ds", at);
	std::string padded = value;
	if (s[at + 1] == '.' || s[at + 1] == '0') {
		const auto digits = static_cast<std::size_t>(std::stoi(s.substr(at + 2)));
		if (padded.size() < digits) padded.insert(0, digits - padded.size(), '0');
	}
	s.replace(at, end - at + 1, padded);
	at += padded.size();
}

} // namespace blupi
