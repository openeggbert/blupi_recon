#include "painter.h"

#include "Microsoft/Xna/Framework/Color.hpp"
#include "Microsoft/Xna/Framework/Graphics/BlendState.hpp"
#include "Microsoft/Xna/Framework/Graphics/SamplerState.hpp"
#include "Microsoft/Xna/Framework/Graphics/SpriteSortMode.hpp"
#include "Microsoft/Xna/Framework/Vector2.hpp"

#include <cmath>

namespace blupi::app {
namespace {

using namespace Microsoft::Xna::Framework;
using namespace Microsoft::Xna::Framework::Graphics;

Rectangle rectangle(const Rect& r) { return { r.left, r.top, r.width(), r.height() }; }
// Between two ticks things stand between pixels; the picture has none there.
Vector2 place(Spot s, Point offset = {}) { return { std::floor(s.x) + static_cast<float>(offset.x), std::floor(s.y) + static_cast<float>(offset.y) }; }

constexpr int kLargestTexture = 8192;

} // namespace

Painter::Painter(GraphicsDevice& device, Storage& storage, const GameData& data)
	: device_(device), batch_(device), book_(storage, data),
	  map_scene_(device, kViewWidth, kViewHeight), map_picture_(device, kMapSize2D.x, kMapSize2D.y)
{
}

std::unique_ptr<Painter::Texture> Painter::upload(const Bitmap& picture)
{
	auto t = std::make_unique<Texture>(device_, picture.width, picture.height);
	t->SetData(picture.rgba.data(), static_cast<int>(picture.rgba.size()));
	return t;
}

const Painter::Texture* Painter::texture(const std::string& name, bool see_through)
{
	const auto key = std::pair(name, see_through);
	if (const auto found = textures_.find(key); found != textures_.end()) return found->second.get();
	const Bitmap* picture = see_through ? book_.picture(name) : book_.background(name);
	auto& kept = textures_[key];            // Also when there is none: it is not looked for again.
	if (picture) kept = upload(*picture);
	return kept.get();
}

const Painter::Texture* Painter::ghost(Atlas atlas, int sprite)
{
	auto& kept = ghosts_[{ atlas, sprite }];
	if (!kept)
		if (const Bitmap* picture = book_.ghost(atlas, sprite)) kept = upload(*picture);
	return kept.get();
}

const Painter::Texture& Painter::black()
{
	if (!black_) black_ = upload(Bitmap::filled(1, 1, 0, 0, 0, 255));
	return *black_;
}

void Painter::forget_pictures()
{
	device_.getTexturesProperty()(0, nullptr);
	textures_.clear();
	ghosts_.clear();
	painted_map_.reset();
}

void Painter::paint(const DrawList& list, const std::string& background)
{
	batch_.Begin(SpriteSortMode::Deferred, &BlendState::AlphaBlend, &SamplerState::PointClamp, nullptr, nullptr);
	for (const DrawCommand& command : list) {
		if (const auto* d = std::get_if<SpriteDraw>(&command)) {
			const auto file = file_of(d->atlas);
			const auto sprite = sprite_place(book_.data(), d->atlas, d->sprite);
			const Texture* t = file && sprite ? texture(*file, true) : nullptr;
			if (t) batch_.Draw(*t, place(d->position, sprite->offset), rectangle(sprite->source), Color::White);
		} else if (const auto* p = std::get_if<PictureDraw>(&command)) {
			const bool is_background = p->atlas == Atlas::Background;
			const auto file = is_background ? std::optional(background) : file_of(p->atlas);
			const Texture* t = file ? texture(*file, !is_background) : nullptr;
			if (t) batch_.Draw(*t, place(p->position), rectangle(p->source), Color::White);
		} else if (const auto* g = std::get_if<GhostlyDraw>(&command)) {
			if (const Texture* t = ghost(g->atlas, g->sprite)) batch_.Draw(*t, place(g->position), Color::White);
		} else if (const auto* bar = std::get_if<BarDraw>(&command)) {
			batch_.Draw(black(), rectangle(bar->place), Color::White);
		} else if (const auto* m = std::get_if<MapDraw>(&command)) {
			if (painted_map_) batch_.Draw(map_picture_, place(m->position), Color::White);
		}
	}
	batch_.End();
}

// The scene of the map in full size first, then small into its frame.
void Painter::paint_map(const MapPicture& map)
{
	device_.SetRenderTarget(&map_scene_);
	device_.Clear(Color::Black);
	paint(map.scene, map.background());

	device_.SetRenderTarget(&map_picture_);
	device_.Clear(Color::Transparent);
	batch_.Begin(SpriteSortMode::Deferred, &BlendState::AlphaBlend, &SamplerState::PointClamp, nullptr, nullptr);
	if (const Texture* frame = texture("map", true)) batch_.Draw(*frame, Vector2(0, 0), Color::White);
	batch_.Draw(map_scene_, Rectangle(0, 0, kMapInside.x, kMapInside.y), Rectangle(0, 0, kMapSeen.x, kMapSeen.y), Color::White);
	batch_.End();
}

void Painter::fit(int picture_width, int width, int height)
{
	const double scale = std::min(static_cast<double>(width) / picture_width, static_cast<double>(height) / kViewHeight);
	view_.Width = static_cast<int>(std::lround(picture_width * scale));
	view_.Height = static_cast<int>(std::lround(kViewHeight * scale));
	view_.X = (width - view_.Width) / 2;
	view_.Y = (height - view_.Height) / 2;
}

void Painter::draw(const Game& game, int width, int height, float part)
{
	book_.choose_colours(game.true_backgrounds, game.true_scenery);
	if (book_.generation() != generation_) {
		generation_ = book_.generation();
		forget_pictures();
	}
	if (game.map() && game.map_shared() != painted_map_) {
		painted_map_ = game.map_shared();
		paint_map(*painted_map_);
	}

	const int picture_width = game.picture_width();
	if (!game_picture_ || game_picture_->getWidthProperty() != picture_width) {
		device_.getTexturesProperty()(0, nullptr);
		game_picture_ = std::make_unique<Target>(device_, picture_width, kViewHeight);
		enlarged_.reset();
	}
	list_.clear();
	game.draw(list_, part);
	device_.SetRenderTarget(game_picture_.get());
	device_.Clear(Color::Black);
	paint(list_, game.background());

	// Enlarged by a factor that is not whole, pixels would get different sizes.
	// So first by the next whole factor, every pixel the same, and then made
	// smaller smoothly.
	fit(picture_width, width, height);
	const double scale = static_cast<double>(view_.Height) / kViewHeight;
	const int factor = static_cast<int>(std::ceil(scale));
	const bool whole = scale <= 1.0 || std::fabs(scale - std::round(scale)) < 0.01 || picture_width * factor > kLargestTexture;
	if (!whole) {
		if (!enlarged_ || enlarged_->getHeightProperty() != kViewHeight * factor) {
			device_.getTexturesProperty()(0, nullptr);
			enlarged_ = std::make_unique<Target>(device_, picture_width * factor, kViewHeight * factor);
		}
		device_.SetRenderTarget(enlarged_.get());
		batch_.Begin(SpriteSortMode::Deferred, &BlendState::Opaque, &SamplerState::PointClamp, nullptr, nullptr);
		batch_.Draw(*game_picture_, Rectangle(0, 0, picture_width * factor, kViewHeight * factor), Color::White);
		batch_.End();
	}

	device_.SetRenderTarget(nullptr);
	device_.Clear(Color::Black);
	batch_.Begin(SpriteSortMode::Deferred, &BlendState::Opaque, whole ? &SamplerState::PointClamp : &SamplerState::LinearClamp, nullptr, nullptr);
	batch_.Draw(whole ? *game_picture_ : *enlarged_, view_, Color::White);
	batch_.End();
}

// Straight into the window, smoothly: films have half the size of the game.
void Painter::draw(FilmShow& film, int width, int height)
{
	const int before = film.number();
	const Bitmap& picture = film.picture();
	if (!film_picture_ || film_picture_->getWidthProperty() != picture.width || film_picture_->getHeightProperty() != picture.height) {
		device_.getTexturesProperty()(0, nullptr);
		film_picture_ = upload(picture);
	} else if (film.number() != before) {
		device_.getTexturesProperty()(0, nullptr);
		film_picture_->SetData(picture.rgba.data(), static_cast<int>(picture.rgba.size()));
	}
	fit(kViewWidth, width, height);
	const auto along = [&](int pixels) { return static_cast<int>(std::lround(static_cast<double>(pixels) * view_.Width / kViewWidth)); };
	device_.SetRenderTarget(nullptr);
	device_.Clear(Color::Black);
	batch_.Begin(SpriteSortMode::Deferred, &BlendState::Opaque, &SamplerState::LinearClamp, nullptr, nullptr);
	batch_.Draw(*film_picture_, Rectangle(view_.X + along(kFilmPlace.left), view_.Y + along(kFilmPlace.top), along(kFilmPlace.width()), along(kFilmPlace.height())), Color::White);
	batch_.End();
}

} // namespace blupi::app
