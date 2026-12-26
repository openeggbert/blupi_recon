#include "game/demo.h"

namespace blupi {
namespace {

constexpr std::pair<Key, int> kBits[] = { { Key::Left, 1 }, { Key::Right, 2 }, { Key::Up, 4 }, { Key::Down, 8 }, { Key::Jump, 16 }, { Key::Fire, 32 } };
constexpr std::size_t kHeaderSize = 204;

} // namespace

Keys keys_from_bits(int bits)
{
	Keys k;
	for (const auto& [key, bit] : kBits)
		if ((bits & bit) != 0) k.add(key);
	return k;
}

int bits_of(Keys k)
{
	int bits = 0;
	for (const auto& [key, bit] : kBits)
		if (k.has(key)) bits |= bit;
	return bits;
}

std::optional<DemoRecording> load_demo(std::span<const std::uint8_t> file)
{
	if (file.size() < kHeaderSize) return std::nullopt;
	BinaryReader in(file);
	in.skip(kHeaderSize);
	DemoRecording d;
	for (std::size_t left = (file.size() - kHeaderSize) / 4; left > 0 && d.changes.size() < DemoRecording::kMaxChanges; --left) {
		const int tick = in.i16();
		d.changes.push_back({ tick, keys_from_bits(in.i16()) });
	}
	return d;
}

Bytes save_demo(const DemoRecording& d)
{
	BinaryWriter out;
	out.i16(1);
	out.i16(0);
	out.zeros(kHeaderSize - 4);
	for (const auto& c : d.changes) {
		out.i16(c.tick);
		out.i16(bits_of(c.keys));
	}
	return out.take();
}

} // namespace blupi
