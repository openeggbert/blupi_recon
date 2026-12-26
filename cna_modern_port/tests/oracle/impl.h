// The historical objects themselves. Needs the historical headers before it.
#pragma once
#include "oracle.h"
#include "recorder.h"

struct Oracle::Impl {
	CSound sound;
	CPixmap pixmap;
	CNetwork network;
	CDecor game;
	CDecor* decor = &game;
	Recorder* kept = nullptr;               // The surroundings of this game while it is not in.

	Impl() { game.Create(nullptr, &sound, &pixmap, &network); }
	static void* operator new(std::size_t size);
	static void operator delete(void* p);
};
