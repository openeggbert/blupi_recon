#include "net/play.h"

#include "sim/collision.h"

#include <cstdlib>

namespace blupi {
namespace {

enum class Code : std::uint8_t { Move = 1, Abandon = 8, Lost = 9, Died = 10, Pause = 12 };
constexpr int kMoveHeader = 20, kEventSize = 8, kMostEvents = 5;
constexpr int kMostPacketsATick = 10, kTicksOfGuessing = 5;

// Sparks, splashes and trails: nobody misses one that got lost.
constexpr bool passing(EntityKind k)
{
	using enum EntityKind;
	return one_of(k, Explosion, ExplosionVehicle, ExplosionAnimal, ExplosionFan, ExplosionTransform, ExplosionBalloon, ExplosionTeleport, ExplosionSpark, Explosion9, Explosion10,
		GlueSplash1, GlueSplash2, GlueSplash3, Tentacle, Splash, Bubbles, MagicTrail, ShieldTrail, TreasureTrail, SmallSplash, InverterStart, InverterStop, Exhaust);
}

int bits_of(Keys k)
{
	constexpr Key kOrder[] = { Key::Left, Key::Right, Key::Up, Key::Down, Key::Jump, Key::Fire };
	int bits = 0;
	for (std::size_t i = 0; i < std::size(kOrder); ++i)
		if (k.has(kOrder[i])) bits |= 1 << i;
	return bits;
}

Keys keys_of(int bits)
{
	constexpr Key kOrder[] = { Key::Left, Key::Right, Key::Up, Key::Down, Key::Jump, Key::Fire };
	Keys k;
	for (std::size_t i = 0; i < std::size(kOrder); ++i)
		if (bits >> i & 1) k.add(kOrder[i]);
	return k;
}

struct Encoder {
	Bytes operator()(const MovePacket& p) const
	{
		BinaryWriter out;
		out.u8(kMoveHeader + kEventSize * kMostEvents);     // Always the size of a full one.
		out.u8(static_cast<int>(Code::Move));
		out.i16(bits_of(p.keys));
		out.i32(p.time);
		out.i16(p.position.x);
		out.i16(p.position.y);
		out.i16(p.sprite);
		out.i16(static_cast<int>(p.power));
		out.u8(static_cast<int>(p.atlas));
		out.u8(p.lift & 0xff);
		out.u8(p.guaranteed());
		out.u8(static_cast<int>(p.events.size()));
		for (const WorldEvent& e : p.events) {
			out.u8(static_cast<int>(e.kind));
			out.u8(e.speed & 0xff);
			out.i16(e.x);
			out.i16(e.y);
			out.i16(e.value);
		}
		return out.take();
	}
	static Bytes bare(Code code, int number)
	{
		BinaryWriter out;
		out.u8(4);
		out.u8(static_cast<int>(code));
		out.i16(number);
		return out.take();
	}
	Bytes operator()(const AbandonPacket&) const { return bare(Code::Abandon, 0); }
	Bytes operator()(const LostPacket&) const { return bare(Code::Lost, 0); }
	Bytes operator()(const DiedPacket& p) const { return bare(Code::Died, p.lives_left); }
	Bytes operator()(const PausePacket& p) const { return { 3, static_cast<std::uint8_t>(Code::Pause), static_cast<std::uint8_t>(p.paused) }; }
};

// Lifts that go the same way at the same pace go together.
void set_lifts(World& w, int slot, Leg leg)
{
	if (slot < 0 || slot >= EntityStore::size()) return;
	const Entity& first = w.entities[slot];
	const auto way = [](const Entity& e) { return Point{ std::abs(e.end.x - e.start.x), std::abs(e.end.y - e.start.y) }; };
	for (Entity& e : w.entities) {
		const bool same = e.kind == first.kind && way(e) == way(first) && e.advance_ticks == first.advance_ticks && e.return_ticks == first.return_ticks
			&& e.wait_at_start == first.wait_at_start && e.wait_at_end == first.wait_at_end;
		if (&e != &first && !same) continue;
		e.leg = leg;
		e.leg_time = 0;
	}
}

void obey(World& w, const WorldEvent& e)
{
	const Point place{ e.x, e.y };
	switch (e.kind) {
	case WorldEvent::Kind::EntityStarted: w.spawn(static_cast<EntityKind>(e.value), place, e.speed, false); break;
	case WorldEvent::Kind::EntityRemoved: w.destroy(static_cast<EntityKind>(e.value), place, false); break;
	case WorldEvent::Kind::TileChanged: w.set_tile(place, e.value, false); break;
	case WorldEvent::Kind::SoundPlayed: w.play_at_view(static_cast<Sound>(e.value), place - w.camera.position); break;
	case WorldEvent::Kind::SoundStopped: w.sounds.push_back({ SoundEvent::Kind::Stop, static_cast<Sound>(e.value), {} }); break;
	case WorldEvent::Kind::LiftLeavesStart: set_lifts(w, e.value, Leg::WaitAtStart); break;
	case WorldEvent::Kind::LiftLeavesEnd: set_lifts(w, e.value, Leg::WaitAtEnd); break;
	case WorldEvent::Kind::CloudTaken:
		if (e.value != w.net.team) break;
		if (w.player.power == Power::Cloud) w.player.power = Power::None;
		w.power_gauge.visible = false;
		break;
	}
}

void hear(World& w, RemotePlayer& other, const MovePacket& p)
{
	if (p.time <= other.time) return;               // Came late; a newer one is known.
	other.previous_time = other.time;
	other.time = p.time;
	other.position = p.position;
	other.sprite = p.sprite;
	other.power = p.power;
	other.atlas = p.atlas;
	other.lift = p.lift;
	const int ticks = p.time - other.previous_time;
	other.velocity = ticks > 0 ? Point{ (p.position.x - other.packet_position.x) / ticks, (p.position.y - other.packet_position.y) / ticks } : Point{};
	other.packet_position = p.position;
	other.ticks_since_packet = 0;
	(void)w;
}

// Nothing heard in this tick: he probably went on as before.
void guess(World& w, RemotePlayer& other)
{
	if (!w.net.predict_moves || !other.visible()) return;
	if (other.ticks_since_packet < kTicksOfGuessing) {
		Point end = other.position + other.velocity;
		sweep(w, Rect::inset(other.position, kPlayerSize, 12, 11, 12, 2), other.position, end);
		other.position = end;
	}
	++other.ticks_since_packet;
}

} // namespace

bool MovePacket::guaranteed() const
{
	for (const WorldEvent& e : events) {
		const bool entity = one_of(e.kind, WorldEvent::Kind::EntityStarted, WorldEvent::Kind::EntityRemoved);
		if (entity && !passing(static_cast<EntityKind>(e.value))) return true;
		if (one_of(e.kind, WorldEvent::Kind::TileChanged, WorldEvent::Kind::CloudTaken)) return true;
	}
	return false;
}

Bytes encode(const PlayPacket& p) { return std::visit(Encoder{}, p); }

std::optional<PlayPacket> decode_play_packet(std::span<const std::uint8_t> bytes)
{
	try {
		BinaryReader in(bytes);
		in.skip(1);
		switch (static_cast<Code>(in.u8())) {
		case Code::Abandon: return AbandonPacket{};
		case Code::Lost: return LostPacket{};
		case Code::Died: return DiedPacket{ in.i16() };
		case Code::Pause: return PausePacket{ in.u8() != 0 };
		case Code::Move: {
			MovePacket p;
			p.keys = keys_of(in.i16());
			p.time = in.i32();
			p.position.x = in.i16();
			p.position.y = in.i16();
			p.sprite = in.i16();
			p.power = static_cast<Power>(std::clamp<int>(in.i16(), 0, static_cast<int>(Power::Invisible)));
			p.atlas = static_cast<Atlas>(in.u8());
			p.lift = static_cast<std::int8_t>(in.u8());
			in.skip(1);
			const int events = std::min<int>(in.u8(), kMostEvents);
			for (int i = 0; i < events; ++i) {
				WorldEvent e;
				e.kind = static_cast<WorldEvent::Kind>(in.u8());
				e.speed = static_cast<std::int8_t>(in.u8());
				e.x = in.i16();
				e.y = in.i16();
				e.value = in.i16();
				p.events.push_back(e);
			}
			return p;
		}
		}
	} catch (const std::runtime_error&) {
	}
	return std::nullopt;
}

void exchange_play(World& w, Connection& c, Lobby& lobby, const PlayTexts& texts)
{
	Multiplayer& net = w.net;
	const Player& b = w.player;
	const bool news = !net.outbox.empty() || b.sprite != net.told_sprite || b.position != net.told_position;
	if (news && (!net.pack_moves || w.time % 2 == 0)) {
		net.told_position = b.position;
		net.told_sprite = b.sprite;
		MovePacket p{ .time = w.time, .keys = w.keys, .position = b.position, .sprite = b.sprite, .power = b.in_front ? Power::None : b.power, .atlas = b.atlas, .lift = b.lift, .events = {} };
		for (WorldEvent e; static_cast<int>(p.events.size()) < kMostEvents && net.outbox.pop(e);) p.events.push_back(e);
		c.send(encode(p), p.guaranteed());
	}

	std::array<bool, kTeams> heard{};
	for (int i = 0; i < kMostPacketsATick; ++i) {
		const auto received = c.receive();
		if (!received) break;
		const auto packet = decode_play_packet(received->message);
		const int index = lobby.index_of(received->from);
		if (!packet) continue;
		const auto who = static_cast<std::size_t>(index);
		const std::string name = index < 0 ? std::string() : lobby.players[who].name;
		if (const auto* move = std::get_if<MovePacket>(&*packet)) {
			if (index >= 0 && move->time > net.players[who].time) {
				heard[who] = true;
				hear(w, net.players[who], *move);
			}
			for (const WorldEvent& e : move->events) obey(w, e);
		} else if (std::holds_alternative<AbandonPacket>(*packet) || std::holds_alternative<LostPacket>(*packet)) {
			if (index < 0) continue;
			w.notify(std::holds_alternative<AbandonPacket>(*packet) ? texts.left(name) : texts.lost(name));
			lobby.players[who].present = false;
			net.players[who].present = false;
			net.players[who].sprite = kNoSprite;
		} else if (const auto* died = std::get_if<DiedPacket>(&*packet)) {
			if (index >= 0) w.notify(texts.died(name, died->lives_left));
		} else if (const auto* pause = std::get_if<PausePacket>(&*packet)) {
			w.paused = pause->paused;
		}
	}
	for (std::size_t i = 0; i < net.players.size(); ++i)
		if (!heard[i]) guess(w, net.players[i]);
}

void tell_news(World& w, Connection& c)
{
	for (const PlayerNews n : w.net.news) {
		if (n == PlayerNews::Died) c.send(encode(DiedPacket{ w.progress.lives }), true);
		if (n == PlayerNews::Lost) c.send(encode(LostPacket{}), true);
	}
	w.net.news.clear();
}

} // namespace blupi
