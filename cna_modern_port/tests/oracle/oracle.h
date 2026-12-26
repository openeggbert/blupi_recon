// The historical game behind an interface without its types.
#pragma once

#include "../snapshot.h"

#include <cstdint>
#include <memory>
#include <string>
#include <vector>

// One call of a historical drawing function.
struct DrawCall {
	enum Kind { Icon, HalfIcon, Part, Image } kind;
	int channel, icon, x, y;
	int left = 0, top = 0, right = 0, bottom = 0;       // Of the source, for Part and Image.
	bool operator==(const DrawCall&) const = default;
};

class Oracle {
public:
	enum Key { Left = 1, Right = 2, Up = 4, Down = 8, Jump = 16, Fire = 32 };
	enum class Phase { Play, PlayTest, Build };

	Oracle();
	~Oracle();
	void set_folder(const std::string& data);           // An installed game; written files go to memory.
	std::vector<std::uint8_t> written(const std::string& name) const;
	void provide(const std::string& name, std::vector<std::uint8_t> bytes);

	bool start(int mission, bool custom, Phase phase);
	void set_keys(int keys);
	void step();
	void draw();                                        // Also lets the time pass, as the original did.
	void cheat(int number);
	bool save_game();
	bool load_game();
	bool save_mission(int mission);

	// The build screen. Menus are numbered from 1 (the eraser), as in the original.
	void point_at(int view_x, int view_y);
	void choose_tool(int menu, int index);
	void click(int menu, int index, int view_x, int view_y, bool first, bool control);
	void erase(int view_x, int view_y);
	void set_separate_starts(bool on);

	// --- Several games at once, and several players. Only one game is "in":
	// what it does to its surroundings is kept apart from the others'.
	void enter();
	void leave();
	struct Packet { std::vector<std::uint8_t> bytes; bool guaranteed; bool operator==(const Packet&) const = default; };
	void set_player(int index, bool present, int team, const std::string& name);
	bool start_together(int mission, int team, bool host);      // After set_player for everybody.
	void exchange();                                    // What the original did at the start of every frame.
	std::vector<Packet> take_sent();
	void deliver(int from, const std::vector<std::uint8_t>& bytes);
	std::vector<std::string> notices() const;

	Snapshot snapshot() const;
	const std::vector<DrawCall>& drawn() const;

	struct Impl;
	Impl& impl() { return *impl_; }

private:
	std::unique_ptr<Impl> impl_;
};
