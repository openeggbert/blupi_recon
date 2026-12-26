// The client's side of a Free Direct server: a computer on the Internet to
// which all players connect, so that nobody needs an open port. In a room of
// its own, known only by its secret name, a group of players has what a local
// network would give them: sessions to be held, found and joined.
//
// The protocol is described in free-direct/docs/directplay-relay-protocol.md.
#pragma once

#include "net_enet/web_socket.h"

#include <array>
#include <cstdint>
#include <deque>
#include <vector>

namespace blupi {

class RoomServer {
public:
	static constexpr int kDefaultPort = 51325;
	using SessionId = std::array<std::uint8_t, 16>;
	struct Listed { SessionId id{}; std::string name; std::uint32_t players = 0, most_players = 0; };
	struct Event {
		enum class Kind { Arrived, Left, Ended, Message } kind;
		std::uint32_t who = 0;                  // Its number at the server.
		Bytes message;
	};
	enum class Route : std::uint8_t { ToHolder, ToOne, ToAll };

	RoomServer();
	~RoomServer();

	// These wait for the server's answer; false: see `error`. `kind_of_game`:
	// the server lets into a room only who says the same as who made it.
	bool connect(const std::string& address, const std::string& password, const std::string& kind_of_game);
	bool make_room();
	bool enter_room(const std::string& name);
	std::optional<std::vector<Listed>> sessions();
	bool hold_session(const SessionId& id, const std::string& name, std::uint32_t most_players);
	std::optional<std::uint32_t> join_session(const SessionId& id);         // The number of who holds it.
	// These do not.
	void stop_holding();
	void leave_session();
	void admit(std::uint32_t who);
	void refuse(std::uint32_t who);
	// What need not arrive goes by UDP where the server and the network allow it.
	void send(Route route, std::uint32_t to, const Bytes& message, bool guaranteed);
	std::optional<Event> next();
	void forget_events();
	void disconnect();

	bool connected() const { return connected_; }
	bool by_datagrams() const;
	const std::string& room() const { return room_; }
	const std::string& error() const { return error_; }

	// The name of a room as somebody wrote it, in the way the server writes
	// it (ABCDE-FGHJK-MNPQR-STVWX): alone, in a sentence, or in a link of the
	// web version of the game (then with its server).
	struct Invitation { std::string server, room; };
	static std::optional<std::string> room_name(const std::string& typed);
	static std::optional<Invitation> invitation(const std::string& text);

private:
	struct Datagrams;
	std::optional<Bytes> ask(const Bytes& question, std::uint8_t answer);
	bool hear(const Bytes& message, std::uint8_t awaited, Bytes& answer);   // Is it the awaited one?
	void service();

	WebSocket socket_;
	std::unique_ptr<Datagrams> datagrams_;
	bool connected_ = false;
	std::uint32_t last_question_ = 0;
	std::string room_, error_;
	std::deque<Event> events_;
};

} // namespace blupi
