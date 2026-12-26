#include "net/lobby.h"

#include <algorithm>

namespace blupi {
namespace {

enum class Code : std::uint8_t { Close = 1, Join = 2, Leave = 3, Lobby = 4, Team = 5, Ready = 6, Start = 7, Chat = 11 };
constexpr std::size_t kNameInLobby = 22, kNameInJoin = 20, kChatSize = 100;

constexpr std::size_t size_of(Code code)
{
	switch (code) {
	case Code::Close:
	case Code::Start: return 2;
	case Code::Leave:
	case Code::Team:
	case Code::Ready: return 12;
	case Code::Join: return 28;
	case Code::Chat: return 108;
	case Code::Lobby: return 132;
	}
	return 0;
}

// Every message starts with its size and its code.
Bytes message(Code code, auto&& write)
{
	const std::size_t size = size_of(code);
	BinaryWriter out;
	out.u8(static_cast<int>(size));
	out.u8(static_cast<int>(code));
	write(out);
	Bytes b = out.take();
	b.resize(size);
	return b;
}

void id(BinaryWriter& out, std::uint32_t v) { out.zeros(2); out.i32(static_cast<std::int32_t>(v)); }

struct Encoder {
	Bytes operator()(const CloseMessage&) const { return message(Code::Close, [](auto&) {}); }
	Bytes operator()(const StartMessage&) const { return message(Code::Start, [](auto&) {}); }
	Bytes operator()(const JoinMessage& m) const { return message(Code::Join, [&](auto& out) { id(out, m.id); out.text(m.name, kNameInJoin); }); }
	Bytes operator()(const LeaveMessage& m) const { return message(Code::Leave, [&](auto& out) { id(out, m.id); out.u8(m.host); }); }
	Bytes operator()(const TeamMessage& m) const { return message(Code::Team, [&](auto& out) { id(out, m.id); out.i16(m.team); }); }
	Bytes operator()(const ReadyMessage& m) const { return message(Code::Ready, [&](auto& out) { id(out, m.id); out.u8(m.ready); }); }
	Bytes operator()(const ChatMessage& m) const { return message(Code::Chat, [&](auto& out) { id(out, m.id); out.text(m.text, kChatSize); }); }
	Bytes operator()(const Lobby& m) const
	{
		return message(Code::Lobby, [&](auto& out) {
			out.i16(m.mission);
			for (const LobbyPlayer& p : m.players) {
				out.u8(p.present);
				out.u8(p.ready);
				out.zeros(2);
				out.i32(static_cast<std::int32_t>(p.id));
				out.i16(p.team);
				out.text(p.name, kNameInLobby);
			}
		});
	}
};

} // namespace

Bytes encode(const LobbyMessage& m) { return std::visit(Encoder{}, m); }

std::optional<LobbyMessage> decode_lobby_message(std::span<const std::uint8_t> bytes)
{
	try {
		BinaryReader in(bytes);
		in.skip(1);
		const auto code = static_cast<Code>(in.u8());
		if (bytes.size() != size_of(code)) return std::nullopt;         // The first messages of play have codes of these.
		const auto id = [&] { in.skip(2); return static_cast<std::uint32_t>(in.i32()); };
		switch (code) {
		case Code::Close: return CloseMessage{};
		case Code::Start: return StartMessage{};
		case Code::Join: { const auto who = id(); return JoinMessage{ who, in.text(kNameInJoin) }; }
		case Code::Leave: { const auto who = id(); return LeaveMessage{ who, in.u8() != 0 }; }
		case Code::Team: { const auto who = id(); return TeamMessage{ who, in.i16() }; }
		case Code::Ready: { const auto who = id(); return ReadyMessage{ who, in.u8() != 0 }; }
		case Code::Chat: { const auto who = id(); return ChatMessage{ who, in.text(kChatSize) }; }
		case Code::Lobby: {
			Lobby l;
			l.mission = in.i16();
			for (LobbyPlayer& p : l.players) {
				p.present = in.u8() != 0;
				p.ready = in.u8() != 0;
				in.skip(2);
				p.id = static_cast<std::uint32_t>(in.i32());
				p.team = std::clamp<int>(in.i16(), 0, kTeams - 1);
				p.name = in.text(kNameInLobby);
			}
			return l;
		}
		}
	} catch (const std::runtime_error&) {
	}
	return std::nullopt;
}

int Lobby::index_of(std::uint32_t id) const
{
	const auto it = std::ranges::find_if(players, [&](const LobbyPlayer& p) { return p.present && p.id == id; });
	return it == players.end() ? -1 : static_cast<int>(it - players.begin());
}

LobbyPlayer* Lobby::find(std::uint32_t id)
{
	const int i = index_of(id);
	return i < 0 ? nullptr : &players[static_cast<std::size_t>(i)];
}

bool Lobby::all_ready() const
{
	const auto present = [](const LobbyPlayer& p) { return p.present; };
	return std::ranges::count_if(players, present) > 1 && std::ranges::none_of(players, [](const LobbyPlayer& p) { return p.present && !p.ready; });
}

} // namespace blupi
