#include "files/wave.h"

#include <algorithm>

namespace blupi {
namespace {

std::uint32_t name_of(BinaryReader& in)
{
	std::uint32_t v = 0;
	for (int i = 0; i < 4; ++i) v = v << 8 | in.u8();
	return v;
}
constexpr std::uint32_t four(const char* s) { return static_cast<std::uint32_t>(s[0]) << 24 | static_cast<std::uint32_t>(s[1]) << 16 | static_cast<std::uint32_t>(s[2]) << 8 | static_cast<std::uint32_t>(s[3]); }

} // namespace

std::optional<Wave> load_wave(std::span<const std::uint8_t> file)
{
	try {
		BinaryReader in(file);
		if (name_of(in) != four("RIFF")) return std::nullopt;
		in.skip(4);
		if (name_of(in) != four("WAVE")) return std::nullopt;
		Wave out;
		int bits = 0;
		while (in.position() + 8 <= file.size()) {
			const std::uint32_t name = name_of(in);
			const auto size = std::min(static_cast<std::size_t>(static_cast<std::uint32_t>(in.i32())), file.size() - in.position());
			const std::size_t start = in.position();
			if (name == four("fmt ")) {
				constexpr int kPlainSamples = 1;
				if (in.i16() != kPlainSamples) return std::nullopt;
				out.channels = in.i16();
				out.rate = in.i32();
				in.skip(6);
				bits = in.i16();
			} else if (name == four("data")) {
				if ((bits != 8 && bits != 16) || (out.channels != 1 && out.channels != 2) || out.rate <= 0) return std::nullopt;
				const auto data = file.subspan(start, size);
				if (bits == 16) {
					out.samples.assign(data.begin(), data.end());
					if (out.samples.size() % 2 != 0) out.samples.pop_back();
				} else {
					out.samples = widened(data);
				}
				return out;
			}
			in.skip(start + size + size % 2 - in.position());        // Parts end on two bytes.
		}
	} catch (const std::runtime_error&) {
	}
	return std::nullopt;
}

Bytes widened(std::span<const std::uint8_t> eight_bits)
{
	Bytes out;
	out.reserve(eight_bits.size() * 2);
	for (const std::uint8_t s : eight_bits) {
		const int wide = (s - 128) * 256;
		out.push_back(static_cast<std::uint8_t>(wide & 0xff));
		out.push_back(static_cast<std::uint8_t>(wide >> 8 & 0xff));
	}
	return out;
}

Bytes save_wave(std::span<const float> stereo, int rate)
{
	constexpr int kChannels = 2, kBytes = 2;
	BinaryWriter out;
	const auto name = [&](const char* four_letters) { for (int i = 0; i < 4; ++i) out.u8(four_letters[i]); };
	const auto size = static_cast<std::int32_t>(stereo.size() * kBytes);
	name("RIFF");
	out.i32(36 + size);
	name("WAVE");
	name("fmt ");
	out.i32(16);
	out.i16(1);
	out.i16(kChannels);
	out.i32(rate);
	out.i32(rate * kChannels * kBytes);
	out.i16(kChannels * kBytes);
	out.i16(8 * kBytes);
	name("data");
	out.i32(size);
	for (const float sample : stereo) out.i16(static_cast<int>(std::clamp(sample, -1.0F, 1.0F) * 32767.0F));
	return out.take();
}

} // namespace blupi
