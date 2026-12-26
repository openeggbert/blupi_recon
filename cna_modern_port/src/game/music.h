// Which music should be heard. Whoever can play it follows this.
#pragma once

namespace blupi {

struct MusicState {
	int track = 0;              // 1 to 10; 0 = none.
	bool playing = false;       // False with a track: it will start again from its beginning.
	int starts = 0;             // Grows each time it is to start from the beginning.
	int volume = 0;             // 0 to 20.

	void play(int number, int at_volume)
	{
		if (at_volume == 0) return;
		track = number;
		volume = at_volume;
		playing = true;
		++starts;
	}
	void suspend() { playing = false; }
	void stop() { suspend(); track = 0; }
	void restart(int at_volume) { if (track != 0) play(track, at_volume); }
	// The volume was changed while it was not heard.
	void adapt(int at_volume)
	{
		if (volume == at_volume) return;
		volume = at_volume;
		restart(at_volume);
	}

	friend bool operator==(const MusicState&, const MusicState&) = default;
};

} // namespace blupi
