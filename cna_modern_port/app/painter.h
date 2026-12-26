// The picture of the game on the graphics card: what a draw list says, with
// the pictures of the installed game as textures.
#pragma once

#include "game/film_show.h"
#include "game/game.h"
#include "render/pictures.h"

#include "Microsoft/Xna/Framework/Graphics/GraphicsDevice.hpp"
#include "Microsoft/Xna/Framework/Graphics/RenderTarget2D.hpp"
#include "Microsoft/Xna/Framework/Graphics/SpriteBatch.hpp"
#include "Microsoft/Xna/Framework/Graphics/Texture2D.hpp"
#include "Microsoft/Xna/Framework/Rectangle.hpp"

#include <map>
#include <memory>

namespace blupi::app {

class Painter {
public:
	Painter(Microsoft::Xna::Framework::Graphics::GraphicsDevice& device, Storage& storage, const GameData& data);

	// The whole picture: the game in its own size, then as large as fits into
	// a window of `width` x `height` pixels. `part`: see Game::draw.
	void draw(const Game& game, int width, int height, float part);
	void draw(FilmShow& film, int width, int height);
	// Where the game lies in that window.
	Microsoft::Xna::Framework::Rectangle view() const { return view_; }

private:
	using Texture = Microsoft::Xna::Framework::Graphics::Texture2D;
	using Target = Microsoft::Xna::Framework::Graphics::RenderTarget2D;

	const Texture* texture(const std::string& name, bool see_through);
	const Texture* ghost(Atlas atlas, int sprite);
	std::unique_ptr<Texture> upload(const Bitmap& picture);
	void paint(const DrawList& list, const std::string& background);
	void paint_map(const MapPicture& map);
	void fit(int picture_width, int width, int height);
	void forget_pictures();
	const Texture& black();

	Microsoft::Xna::Framework::Graphics::GraphicsDevice& device_;
	Microsoft::Xna::Framework::Graphics::SpriteBatch batch_;
	PictureBook book_;
	int generation_ = 0;
	std::map<std::pair<std::string, bool>, std::unique_ptr<Texture>> textures_;
	std::map<std::pair<Atlas, int>, std::unique_ptr<Texture>> ghosts_;
	Target map_scene_, map_picture_;
	std::unique_ptr<Target> game_picture_;  // As wide as the game says.
	std::unique_ptr<Target> enlarged_;      // By a whole factor, before it is fitted to the window.
	std::unique_ptr<Texture> black_;
	std::unique_ptr<Texture> film_picture_;
	std::shared_ptr<const MapPicture> painted_map_;
	Microsoft::Xna::Framework::Rectangle view_;
	DrawList list_;
};

} // namespace blupi::app
